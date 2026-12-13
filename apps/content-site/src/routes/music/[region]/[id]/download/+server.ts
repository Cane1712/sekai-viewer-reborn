import {
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { supportedRegions } from "#lib/domain/regions.js";
import { error, type RequestEvent, type RequestHandler } from "@sveltejs/kit";
import {
  getMusicAssetServer,
  getMusicLongPreviewAssetURL,
  getMusicShortPreviewAssetURL,
  getMusicJacketAssetURL
} from "#lib/assets/index.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import {
  publishDownloadTask,
  registerDownloadTaskAbort,
  type DownloadTaskSnapshot,
  type DownloadTaskState,
  unregisterDownloadTaskAbort
} from "#lib/server/download-progress.js";
import { buildAttachmentContentDisposition } from "#lib/server/content-disposition.js";
import { getInternalRemoteAssetBaseUrl, getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseMusicDetail } from "#lib/server/music-detail.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import { TagLib, type Picture } from "taglib-wasm";

const SUPPORTED_DOWNLOAD_FORMATS = new Set(["mp3", "flac", "wav"]);
const PARALLEL_DOWNLOAD_MIN_BYTES = 8 * 1024 * 1024;
const PARALLEL_DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
const PARALLEL_DOWNLOAD_CONCURRENCY = 6;

let tagLibPromise: Promise<TagLib> | null = null;

const getTagLib = (): Promise<TagLib> => {
  if (!tagLibPromise) {
    tagLibPromise = TagLib.initialize();
  }

  return tagLibPromise;
};

const sanitizeFilename = (value: string): string => {
  const sanitized = Array.from(value.trim(), (character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    const isControlCharacter = codePoint <= 0x1f || codePoint === 0x7f;
    return isControlCharacter || '<>:"/\\|?*'.includes(character) ? "-" : character;
  })
    .join("")
    .replace(/\s+/g, " ")
    .slice(0, 160);

  return sanitized || "music";
};

const getAudioMimeType = (format: string): string => {
  if (format === "wav") {
    return "audio/wav";
  }

  if (format === "flac") {
    return "audio/flac";
  }

  return "audio/mpeg";
};

const isAbortError = (value: unknown): boolean =>
  value instanceof Error && value.name === "AbortError";

const ensureNotAborted = (signal: AbortSignal): void => {
  if (signal.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
};

const createProgressReporter = (taskId: string | null) => {
  let lastProgress = -1;
  let lastDetail = "";
  let lastState: DownloadTaskState | "" = "";

  const report = (
    state: DownloadTaskState,
    progress: number,
    detail = ""
  ): DownloadTaskSnapshot | null => {
    if (!taskId) {
      return null;
    }

    const normalizedProgress = Math.max(0, Math.min(100, Math.round(progress)));
    if (state === lastState && normalizedProgress === lastProgress && detail === lastDetail) {
      return null;
    }

    lastState = state;
    lastProgress = normalizedProgress;
    lastDetail = detail;
    return publishDownloadTask(taskId, {
      state,
      progress: normalizedProgress,
      detail
    });
  };

  return {
    waiting(detail = ""): void {
      report("waiting", 0, detail);
    },
    fetching(progress: number, detail = ""): void {
      report("fetching", progress, detail);
    },
    tagging(progress: number, detail = ""): void {
      report("tagging", progress, detail);
    },
    finalizing(progress: number, detail = ""): void {
      report("finalizing", progress, detail);
    },
    done(detail = ""): void {
      report("done", 100, detail);
    },
    error(detail = ""): void {
      report("error", 100, detail);
    }
  };
};

const readBinaryResponse = async (
  response: Response,
  onChunk?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<Uint8Array> => {
  const totalBytesHeader = Number(response.headers.get("content-length") ?? "");
  const totalBytes =
    Number.isFinite(totalBytesHeader) && totalBytesHeader > 0 ? totalBytesHeader : null;

  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    onChunk?.(buffer.byteLength, totalBytes ?? buffer.byteLength);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    if (!value) {
      continue;
    }

    chunks.push(value);
    loadedBytes += value.byteLength;
    onChunk?.(loadedBytes, totalBytes);
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return merged;
};

const fetchBinary = async (
  fetchFn: RequestEvent["fetch"],
  url: string,
  signal: AbortSignal,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<Uint8Array> => {
  ensureNotAborted(signal);
  const response = await fetchFn(url, { signal });
  if (!response.ok) {
    throw error(response.status, "Failed to fetch remote asset.");
  }

  return readBinaryResponse(response, onProgress);
};

const probeParallelDownload = async (
  fetchFn: RequestEvent["fetch"],
  url: string,
  signal: AbortSignal
): Promise<{ size: number; supportsRanges: boolean } | null> => {
  ensureNotAborted(signal);
  const response = await fetchFn(url, { method: "HEAD", signal });
  if (!response.ok) {
    return null;
  }

  const size = Number(response.headers.get("content-length") ?? "");
  if (!Number.isFinite(size) || size <= 0) {
    return null;
  }

  const supportsRanges =
    response.headers.get("accept-ranges")?.toLowerCase().includes("bytes") ?? false;

  return { size, supportsRanges };
};

const fetchBinaryRange = async (
  fetchFn: RequestEvent["fetch"],
  url: string,
  start: number,
  end: number,
  signal: AbortSignal,
  onProgress?: (loadedBytes: number) => void
): Promise<Uint8Array> => {
  ensureNotAborted(signal);
  const response = await fetchFn(url, {
    headers: {
      range: `bytes=${start}-${end}`
    },
    signal
  });

  if (response.status !== 206) {
    throw new Error(`Expected partial content for ${url}, got ${response.status}`);
  }

  const chunk = await readBinaryResponse(response, (loadedBytes) => {
    onProgress?.(loadedBytes);
  });
  const expectedLength = end - start + 1;
  if (chunk.byteLength !== expectedLength) {
    throw new Error(`Expected ${expectedLength} bytes for ${url}, got ${chunk.byteLength}`);
  }

  return chunk;
};

const fetchBinaryWithAcceleration = async ({
  fetchFn,
  url,
  signal,
  onProgress
}: {
  fetchFn: RequestEvent["fetch"];
  url: string;
  signal: AbortSignal;
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void;
}): Promise<Uint8Array> => {
  const probe = await probeParallelDownload(fetchFn, url, signal).catch((probeError) => {
    if (isAbortError(probeError)) {
      throw probeError;
    }

    return null;
  });

  if (!probe || !probe.supportsRanges || probe.size < PARALLEL_DOWNLOAD_MIN_BYTES) {
    return fetchBinary(fetchFn, url, signal, onProgress);
  }

  const ranges: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < probe.size; start += PARALLEL_DOWNLOAD_CHUNK_BYTES) {
    ranges.push({
      start,
      end: Math.min(start + PARALLEL_DOWNLOAD_CHUNK_BYTES - 1, probe.size - 1)
    });
  }

  const merged = new Uint8Array(probe.size);
  let nextRangeIndex = 0;
  let loadedBytes = 0;

  try {
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL_DOWNLOAD_CONCURRENCY, ranges.length) }, async () => {
        while (nextRangeIndex < ranges.length) {
          const currentIndex = nextRangeIndex;
          nextRangeIndex += 1;
          const { start, end } = ranges[currentIndex];
          let previousLoadedBytes = 0;
          const chunk = await fetchBinaryRange(
            fetchFn,
            url,
            start,
            end,
            signal,
            (rangeLoadedBytes) => {
              const delta = rangeLoadedBytes - previousLoadedBytes;
              if (delta <= 0) {
                return;
              }

              previousLoadedBytes = rangeLoadedBytes;
              loadedBytes += delta;
              onProgress?.(loadedBytes, probe.size);
            }
          );
          merged.set(chunk, start);
        }
      })
    );

    onProgress?.(probe.size, probe.size);
    return merged;
  } catch (parallelDownloadError) {
    if (isAbortError(parallelDownloadError)) {
      throw parallelDownloadError;
    }

    console.warn("Falling back to single-request audio download.", parallelDownloadError);
    return fetchBinary(fetchFn, url, signal, onProgress);
  }
};

export const GET: RequestHandler = async ({ params, fetch, request, url }) => {
  const musicId = params.id?.trim() ?? "";
  if (!musicId) {
    throw error(400, "Missing music id.");
  }

  const region: SupportedRegion = normalizeRegion(params.region);
  const format = (url.searchParams.get("format") ?? "mp3").trim().toLowerCase();
  if (!SUPPORTED_DOWNLOAD_FORMATS.has(format)) {
    throw error(400, "Unsupported music download format.");
  }

  const vocalId = url.searchParams.get("vocalId")?.trim() ?? "";
  const previewMode = url.searchParams.get("mode") === "short" ? "short" : "long";

  const taskId = url.searchParams.get("taskId")?.trim() || null;
  const progress = createProgressReporter(taskId);
  const abortController = new AbortController();

  if (taskId) {
    registerDownloadTaskAbort(taskId, () => {
      abortController.abort();
    });
  }

  const abortFromRequest = (): void => {
    abortController.abort();
  };
  request.signal.addEventListener("abort", abortFromRequest, { once: true });

  try {
    progress.waiting("preparing");

    const baseUrl = getMasterApiBaseUrl();
    const response = await getMusicsByRegionByIdDetail({
      baseUrl,
      path: { region, id: musicId },
      query: { spoiler: readSpoilerQuery(url.searchParams) }
    });

    if (response.error) {
      throw error(404, "Music not found.");
    }

    const music = parseMusicDetail(response.data);
    if (!music) {
      throw error(404, "Music not found.");
    }

    // Find the vocal to download
    const targetVocal = vocalId
      ? music.vocals.find((v) => v.id === vocalId)
      : music.vocals.find((v) => v.assetBundleName && v.assetBundleName.trim().length > 0);

    if (!targetVocal?.assetBundleName) {
      throw error(404, "No vocal track available for download.");
    }

    const internalRemoteAssetBaseUrl = getInternalRemoteAssetBaseUrl();

    const availabilityResponse = await getMusicsRegionsByIdAvailability({
      baseUrl,
      path: { id: musicId }
    });

    const availabilityData: unknown = availabilityResponse.data;
    let availabilityRegions: unknown[] | null = null;
    if (Array.isArray(availabilityData)) {
      availabilityRegions = availabilityData as unknown[];
    } else if (
      availabilityData !== null &&
      typeof availabilityData === "object" &&
      "regions" in availabilityData &&
      Array.isArray(availabilityData.regions)
    ) {
      availabilityRegions = availabilityData.regions as unknown[];
    }

    let availableRegions: SupportedRegion[];
    if (availabilityResponse.error || availabilityRegions === null) {
      availableRegions = [region];
    } else {
      availableRegions = availabilityRegions.filter(
        (r): r is SupportedRegion =>
          typeof r === "string" && supportedRegions.includes(r as SupportedRegion)
      );
    }

    const assetServer = getMusicAssetServer(region, availableRegions);

    const audioUrl =
      previewMode === "short"
        ? getMusicShortPreviewAssetURL(
            targetVocal.assetBundleName,
            assetServer,
            format,
            internalRemoteAssetBaseUrl
          )
        : getMusicLongPreviewAssetURL(
            targetVocal.assetBundleName,
            assetServer,
            format,
            internalRemoteAssetBaseUrl
          );

    const coverUrl = music.assetBundleName
      ? getMusicJacketAssetURL(music.assetBundleName, assetServer, internalRemoteAssetBaseUrl)
      : null;

    progress.fetching(2, "fetching-audio");
    const audioBytes = await fetchBinaryWithAcceleration({
      fetchFn: fetch,
      url: audioUrl,
      signal: abortController.signal,
      onProgress: (loadedBytes, totalBytes) => {
        if (!totalBytes || totalBytes <= 0) {
          return;
        }

        const ratio = loadedBytes / totalBytes;
        progress.fetching(2 + ratio * 78, "fetching-audio");
      }
    });

    progress.fetching(82, "fetching-cover");
    const [coverBytes, tagLib] = await Promise.all([
      coverUrl
        ? fetchBinary(fetch, coverUrl, abortController.signal).catch((coverError) => {
            if (isAbortError(coverError)) {
              throw coverError;
            }

            return null;
          })
        : Promise.resolve(null),
      getTagLib()
    ]);

    ensureNotAborted(abortController.signal);
    progress.tagging(88, "writing-metadata");
    const taggedAudio = await tagLib
      .edit(audioBytes, async (file) => {
        const tag = file.tag();
        tag.setTitle(music.title);

        if (music.composer) {
          tag.setArtist(music.composer);
        }

        if (music.arranger) {
          file.setProperty("albumArtist", music.arranger);
        } else if (music.composer) {
          file.setProperty("albumArtist", music.composer);
        }

        tag.setAlbum(music.title);

        if (music.lyricist) {
          file.setProperty("lyrics", music.lyricist);
        }

        if (targetVocal.vocalType) {
          tag.setComment(targetVocal.vocalType);
        }

        if (coverBytes) {
          file.setPictures([
            {
              data: coverBytes,
              mimeType: "image/webp",
              type: "FrontCover",
              description: music.title
            } satisfies Picture
          ]);
        }

        file.save();
      })
      .catch((routeError) => {
        console.error("Failed to embed music metadata on the server.", routeError);
        return audioBytes;
      });

    ensureNotAborted(abortController.signal);
    progress.finalizing(98, "finalizing");

    const vocalSuffix = targetVocal.vocalType
      ? `-${targetVocal.vocalType.replace(/\s+/g, "-")}`
      : "";
    const modeSuffix = previewMode === "short" ? "-short" : "";
    const fileName = sanitizeFilename(`${music.id}${vocalSuffix}${modeSuffix}-${region}.${format}`);
    const body = Uint8Array.from(taggedAudio);

    progress.done("ready");

    return new Response(body, {
      headers: {
        "content-type": getAudioMimeType(format),
        "content-disposition": buildAttachmentContentDisposition({
          fallbackName: `${music.id}-${region}-${targetVocal.id}-${previewMode}.${format}`,
          fileName
        }),
        "cache-control": "no-store",
        "content-length": String(body.byteLength)
      }
    });
  } catch (routeError) {
    if (isAbortError(routeError)) {
      progress.error("cancelled");
      return new Response(null, { status: 499 });
    }

    progress.error("failed");
    throw routeError;
  } finally {
    if (taskId) {
      unregisterDownloadTaskAbort(taskId);
    }
    request.signal.removeEventListener("abort", abortFromRequest);
  }
};
