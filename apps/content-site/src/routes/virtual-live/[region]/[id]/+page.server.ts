import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getMusicsByRegionById,
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability,
  getVirtualLivesByRegionById,
  getVirtualLivesByRegionByIdSchedules,
  getVirtualLivesByRegionByIdSetlists,
  getVirtualLivesRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { getMusicAssetServer } from "#lib/assets/index.js";
import { regionLabels, type SupportedRegion } from "#lib/domain/regions.js";
import { normalizeAvailableRegions } from "#lib/server/available-regions.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import {
  parseVirtualLiveDetail,
  parseVirtualLiveSetlistItems,
  buildCharacterUnitEnrichmentMap,
  enrichVirtualLiveCharacters,
  type VirtualLiveDetail
} from "#lib/server/virtual-live-detail.js";
import { aggregateGameCharacterUnitsByRegion } from "#lib/server/character-pages.js";
import { parseMusicDetail } from "#lib/server/music-detail.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache, isNotFoundRender, skipPageCache } from "#lib/server/page-cache.js";

type VirtualLivePayload = {
  virtualLive: VirtualLiveDetail | null;
  debugVirtualLiveJson: string | null;
  /** The `server` message key of a load failure; the page translates it. */
  error: "failedToLoadVirtualLiveData" | null;
};

type VirtualLiveAggregateLookup = {
  region: SupportedRegion;
  virtualLive: VirtualLiveDetail | null;
  loadFailed: boolean;
  availableRegions: SupportedRegion[];
  exists: boolean;
  rawPayloadJson: string | null;
};

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

const getString = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return null;
};

const parseVirtualLiveSchedules = (items: unknown): VirtualLiveDetail["schedules"] => {
  if (!Array.isArray(items)) {
    return [];
  }

  const getNumber = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const getDateValue = (value: unknown): string | number | null => {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    return typeof value === "string" && value.trim().length > 0 ? value : null;
  };

  return items
    .map((item) => {
      const node = getObject(item);
      if (!node) {
        return null;
      }

      return {
        id: getNumber(node["id"]),
        virtualLiveId: getNumber(node["virtualLiveId"]),
        seq: getNumber(node["seq"]),
        startAt: getDateValue(node["startAt"]),
        endAt: getDateValue(node["endAt"]),
        isAfterEvent: typeof node["isAfterEvent"] === "boolean" ? node["isAfterEvent"] : null,
        noticeGroupId: getNumber(node["noticeGroupId"])
      };
    })
    .filter((schedule): schedule is VirtualLiveDetail["schedules"][number] => schedule !== null);
};

/**
 * Resolve the human-readable title and jacket asset bundle for a positive
 * integer `musicId`.
 *
 * Returns `null` on any failure (missing id, non-positive id, SDK error,
 * empty response, or a response carrying no usable title). Failures are
 * always optional and never make the caller's result unavailable; a failed
 * request other than a 404 calls `onFailure`.
 */
const fetchScreenMvMusicDisplay = async (
  baseUrl: string,
  region: SupportedRegion,
  musicId: number | null,
  onFailure: () => void
): Promise<{ title: string; assetBundleName: string | null } | null> => {
  if (typeof musicId !== "number" || !Number.isInteger(musicId) || musicId <= 0) {
    return null;
  }

  try {
    const response = await getMusicsByRegionById({
      baseUrl,
      path: { region, id: String(musicId) }
    });
    if (response.error || !response.data) {
      if (response.response?.status !== 404) onFailure();
      return null;
    }

    const music = getObject(response.data);
    const title = getString(music?.["title"]);
    return title
      ? {
          title,
          assetBundleName: getString(music?.["assetbundleName"] ?? music?.["assetBundleName"])
        }
      : null;
  } catch {
    onFailure();
    return null;
  }
};

/**
 * Choose the asset region for a music's jacket from the music's region
 * availability. A failed lookup falls back to the current region.
 */
const fetchMusicAssetRegion = async (
  baseUrl: string,
  region: SupportedRegion,
  musicId: number,
  onFailure: () => void
): Promise<SupportedRegion> => {
  try {
    const response = await getMusicsRegionsByIdAvailability({
      baseUrl,
      path: { id: String(musicId) }
    });
    if (response.error) onFailure();
    const availableRegions = response.error
      ? []
      : normalizeAvailableRegions(response.data, { regionMaps: true });
    return getMusicAssetServer(
      region,
      availableRegions.length > 0 ? availableRegions : [region]
    ) as SupportedRegion;
  } catch {
    onFailure();
    return region;
  }
};

/**
 * Enrich a parsed Virtual Live detail's `screenMvMusicVocal` with a fetched
 * music display data, when a valid `musicId` is present.
 *
 * Immutable: returns a new detail object and never mutates the input. When
 * there is no `screenMvMusicVocal`, no valid `musicId`, or the lookup fails,
 * the detail is returned unchanged (with display fields left undefined → null
 * on serialization). The `musicId` is already captured by the parser so the
 * UI retains a `/music/:region/:id` link with a useful fallback.
 */
const enrichScreenMvMusicDisplay = async (
  detail: VirtualLiveDetail,
  baseUrl: string,
  region: SupportedRegion,
  onFailure: () => void
): Promise<VirtualLiveDetail> => {
  const screenMv = detail.screenMvMusicVocal;
  if (!screenMv || typeof screenMv.musicId !== "number" || screenMv.musicId <= 0) {
    return detail;
  }

  // Reuse the jacket region already resolved for a setlist song; otherwise the
  // Screen MV song needs its own lookup: its jacket bucket follows the song's own
  // availability (JP first), not the page region.
  const setlistAssetRegion =
    detail.setlists.find((setlist) => setlist.musicId === screenMv.musicId)?.music?.assetRegion ??
    null;
  const [music, musicAssetRegion] = await Promise.all([
    fetchScreenMvMusicDisplay(baseUrl, region, screenMv.musicId, onFailure),
    setlistAssetRegion ?? fetchMusicAssetRegion(baseUrl, region, screenMv.musicId, onFailure)
  ]);
  if (music === null) {
    return detail;
  }

  return {
    ...detail,
    screenMvMusicVocal: {
      ...screenMv,
      musicTitle: music.title,
      musicAssetBundleName: music.assetBundleName,
      musicAssetRegion
    }
  };
};

const enrichSetlistMusic = async (
  detail: VirtualLiveDetail,
  baseUrl: string,
  region: SupportedRegion,
  spoiler: boolean,
  onFailure: () => void
): Promise<VirtualLiveDetail> => {
  const musicIds = [
    ...new Set(
      detail.setlists
        .filter((setlist) => setlist.virtualLiveSetlistType === "music")
        .map((setlist) => setlist.musicId)
        .filter((id): id is number => typeof id === "number" && Number.isSafeInteger(id) && id > 0)
    )
  ];
  if (musicIds.length === 0) return detail;

  const BATCH_SIZE = 5;
  const entries: Array<
    readonly [
      number,
      {
        music: NonNullable<ReturnType<typeof parseMusicDetail>>;
        assetRegion: SupportedRegion;
      } | null
    ]
  > = [];
  for (let offset = 0; offset < musicIds.length; offset += BATCH_SIZE) {
    const batch = musicIds.slice(offset, offset + BATCH_SIZE);
    const batchEntries = await Promise.all(
      batch.map(async (musicId) => {
        try {
          const [detailResponse, availabilityResponse] = await Promise.all([
            getMusicsByRegionByIdDetail({
              baseUrl,
              path: { region, id: String(musicId) },
              query: { spoiler }
            }),
            getMusicsRegionsByIdAvailability({ baseUrl, path: { id: String(musicId) } })
          ]);
          if (detailResponse.error) {
            if (detailResponse.response?.status !== 404) onFailure();
            return [musicId, null] as const;
          }
          const music = parseMusicDetail(detailResponse.data);
          if (!music) return [musicId, null] as const;
          if (availabilityResponse.error) onFailure();
          const availableRegions = availabilityResponse.error
            ? [region]
            : normalizeAvailableRegions(availabilityResponse.data, { regionMaps: true });
          return [
            musicId,
            {
              music,
              assetRegion: getMusicAssetServer(
                region,
                availableRegions.length > 0 ? availableRegions : [region]
              ) as SupportedRegion
            }
          ] as const;
        } catch {
          onFailure();
          return [musicId, null] as const;
        }
      })
    );
    entries.push(...batchEntries);
  }
  const musicById = new Map(entries);

  return {
    ...detail,
    setlists: detail.setlists.map((setlist) => {
      if (setlist.virtualLiveSetlistType !== "music" || setlist.musicId === null) return setlist;
      const entry = musicById.get(setlist.musicId);
      if (!entry) return setlist;
      const selectedVocal =
        setlist.musicVocalId === null
          ? null
          : (entry.music.vocals.find((vocal) => Number(vocal.id) === setlist.musicVocalId) ?? null);
      return {
        ...setlist,
        music: {
          id: entry.music.id,
          title: entry.music.title,
          jacketAssetBundleName: entry.music.assetBundleName,
          fillerSec: entry.music.fillerSec,
          artist: entry.music.creatorArtist?.name ?? null,
          assetRegion: entry.assetRegion,
          vocal: selectedVocal
            ? {
                id: selectedVocal.id,
                vocalType: selectedVocal.vocalType,
                assetBundleName: selectedVocal.assetBundleName,
                characters: selectedVocal.characters ?? []
              }
            : null
        }
      };
    })
  };
};

/** `onFailure` is called when a part of the page (schedules, setlist, names, songs) failed. */
const fetchVirtualLiveAggregate = async (
  baseUrl: string,
  region: SupportedRegion,
  virtualLiveId: string,
  spoiler: boolean,
  onFailure: () => void
): Promise<VirtualLiveAggregateLookup> => {
  try {
    const [detailResponse, schedulesResponse, setlistsResponse, unitsAggregate] = await Promise.all(
      [
        getVirtualLivesByRegionById({ baseUrl, path: { region, id: virtualLiveId } }),
        getVirtualLivesByRegionByIdSchedules({ baseUrl, path: { region, id: virtualLiveId } }),
        getVirtualLivesByRegionByIdSetlists({ baseUrl, path: { region, id: virtualLiveId } }),
        aggregateGameCharacterUnitsByRegion(baseUrl, region).catch(() => ({
          data: { items: [] },
          loadFailed: true
        }))
      ]
    );

    if (detailResponse.error) {
      return {
        region,
        virtualLive: null,
        loadFailed: true,
        availableRegions: [],
        exists: false,
        rawPayloadJson: null
      };
    }

    const baseDetail = parseVirtualLiveDetail(detailResponse.data);
    if (!baseDetail) {
      return {
        region,
        virtualLive: null,
        loadFailed: false,
        availableRegions: [],
        exists: false,
        rawPayloadJson: null
      };
    }

    if (
      unitsAggregate.loadFailed ||
      (baseDetail.schedules.length === 0 && schedulesResponse.error) ||
      (baseDetail.setlists.length === 0 && setlistsResponse.error)
    ) {
      onFailure();
    }
    const schedules = getObject(schedulesResponse.data);
    const setlists = getObject(setlistsResponse.data);

    const mergedDetail: VirtualLiveDetail = {
      ...baseDetail,
      schedules:
        baseDetail.schedules.length > 0
          ? baseDetail.schedules
          : parseVirtualLiveSchedules(schedules?.["items"]),
      setlists:
        baseDetail.setlists.length > 0
          ? baseDetail.setlists
          : parseVirtualLiveSetlistItems(setlists?.["items"])
    };

    const enrichmentMap = buildCharacterUnitEnrichmentMap(
      unitsAggregate.data,
      unitsAggregate.loadFailed
    );
    const enrichedDetail = enrichVirtualLiveCharacters(mergedDetail, enrichmentMap);

    const detailWithSetlistMusic = await enrichSetlistMusic(
      enrichedDetail,
      baseUrl,
      region,
      spoiler,
      onFailure
    );
    const detailWithMusicTitle = await enrichScreenMvMusicDisplay(
      detailWithSetlistMusic,
      baseUrl,
      region,
      onFailure
    );

    return {
      region,
      virtualLive: detailWithMusicTitle,
      loadFailed: false,
      availableRegions: normalizeAvailableRegions(detailResponse.data, { regionMaps: true }),
      exists: true,
      rawPayloadJson: JSON.stringify(detailResponse.data, null, 2)
    };
  } catch {
    return {
      region,
      virtualLive: null,
      loadFailed: true,
      availableRegions: [],
      exists: false,
      rawPayloadJson: null
    };
  }
};

const fetchAvailableRegions = async ({
  baseUrl,
  virtualLiveId,
  region,
  aggregatePromise
}: {
  baseUrl: string;
  virtualLiveId: string;
  region: SupportedRegion;
  aggregatePromise: Promise<VirtualLiveAggregateLookup>;
}): Promise<SupportedRegion[]> => {
  const aggregate = await aggregatePromise;
  let detectedRegions = aggregate.availableRegions;

  if (!aggregate.exists && detectedRegions.length === 0) {
    try {
      const response = await getVirtualLivesRegionsByIdAvailability({
        baseUrl,
        path: { id: virtualLiveId }
      });
      detectedRegions = response.error
        ? []
        : normalizeAvailableRegions(response.data, { regionMaps: true });
    } catch {
      detectedRegions = [];
    }
  }

  if (aggregate.exists && !detectedRegions.includes(region)) {
    return [region, ...detectedRegions];
  }

  return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
};

const fetchVirtualLivePayload = async (
  aggregatePromise: Promise<VirtualLiveAggregateLookup>
): Promise<VirtualLivePayload> => {
  try {
    const aggregate = await aggregatePromise;

    return {
      virtualLive: aggregate.virtualLive,
      debugVirtualLiveJson: dev ? aggregate.rawPayloadJson : null,
      error: aggregate.loadFailed ? "failedToLoadVirtualLiveData" : null
    };
  } catch {
    return {
      virtualLive: null,
      debugVirtualLiveJson: null,
      error: "failedToLoadVirtualLiveData"
    };
  }
};

export const load: PageServerLoad = async ({ params, url, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const virtualLiveId = params.id;

  const region: SupportedRegion = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const aggregatePromise = fetchVirtualLiveAggregate(
    baseUrl,
    region,
    virtualLiveId,
    readSpoilerQuery(url.searchParams),
    () => skipPageCache(locals)
  );

  const availableRegions = fetchAvailableRegions({
    baseUrl,
    virtualLiveId,
    region,
    aggregatePromise
  });
  const virtualLivePayload = fetchVirtualLivePayload(aggregatePromise);
  await holdForPageCache(locals, [availableRegions, virtualLivePayload], ([, payload]) =>
    isNotFoundRender(payload, "virtualLive")
  );

  return {
    virtualLiveId,
    region,
    regionLabel: regionLabels[region],
    availableRegions,
    virtualLivePayload
  };
};
