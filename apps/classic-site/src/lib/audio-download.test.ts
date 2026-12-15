import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AudioDownload,
  audioDownloadStageText,
  fileNameFromDisposition,
  musicDownloadQuery
} from "./audio-download.svelte.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

const labels = {
  preparing: "Preparing",
  fetchingAudio: "Audio",
  fetchingCover: "Cover",
  writingMetadata: "Tags",
  finalizing: "Finalizing",
  ready: "Ready",
  failed: "Failed",
  cancelled: "Cancelled"
};

describe("audioDownloadStageText", () => {
  it("names the known stages and passes others through", () => {
    expect(audioDownloadStageText("fetching-audio", labels)).toBe("Audio");
    expect(audioDownloadStageText("writing-metadata", labels)).toBe("Tags");
    expect(audioDownloadStageText("other", labels)).toBe("other");
  });
});

describe("fileNameFromDisposition", () => {
  it("prefers the encoded name", () => {
    expect(
      fileNameFromDisposition(
        "attachment; filename=\"a.mp3\"; filename*=UTF-8''%E6%9B%B2.mp3",
        "x.mp3"
      )
    ).toBe("曲.mp3");
  });

  it("reads the plain name or falls back", () => {
    expect(fileNameFromDisposition('attachment; filename="a.mp3"', "x.mp3")).toBe("a.mp3");
    expect(fileNameFromDisposition(null, "x.mp3")).toBe("x.mp3");
  });
});

describe("musicDownloadQuery", () => {
  it("asks for the spoiler vocal set when the page shows spoilers", () => {
    const query = { format: "mp3", vocalId: "17", mode: "long" as const, trim: true };
    expect(musicDownloadQuery({ ...query, spoiler: true })).toBe(
      "format=mp3&vocalId=17&mode=long&trim=1&spoiler=true"
    );
    expect(musicDownloadQuery({ ...query, spoiler: false })).toBe(
      "format=mp3&vocalId=17&mode=long&trim=1"
    );
    expect(musicDownloadQuery({ ...query, mode: "short", spoiler: false })).toBe(
      "format=mp3&vocalId=17&mode=short"
    );
  });
});

describe("AudioDownload", () => {
  const stubStream = () => {
    const sources: { url: string; closed: boolean }[] = [];
    vi.stubGlobal(
      "EventSource",
      class {
        onmessage: unknown = null;
        onerror: unknown = null;
        readonly entry: { url: string; closed: boolean };
        constructor(url: string) {
          this.entry = { url, closed: false };
          sources.push(this.entry);
        }
        close() {
          this.entry.closed = true;
        }
      }
    );
    return sources;
  };

  it("aborts the request and closes the progress stream when disposed", async () => {
    const sources = stubStream();
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            signal = init?.signal ?? undefined;
            signal?.addEventListener("abort", () => reject(signal?.reason));
          })
      )
    );
    const download = new AudioDownload();
    const result = download.run("/download", "/progress", "a.mp3");
    expect(download.active).toBe(true);

    download.dispose();

    expect(signal?.aborted).toBe(true);
    expect(sources).toEqual([expect.objectContaining({ closed: true })]);
    expect(download.active).toBe(false);
    // Leaving the page is not a failure the visitor is told about.
    await expect(result).resolves.toBe(true);
  });

  it("downloads without progress when the progress stream cannot be created", async () => {
    vi.stubGlobal(
      "EventSource",
      class {
        constructor() {
          throw new DOMException("blocked", "SecurityError");
        }
      }
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 500 }))
    );
    const download = new AudioDownload();

    await expect(download.run("/download", "/progress", "a.mp3")).resolves.toBe(false);
    expect(download.active).toBe(false);
  });
});
