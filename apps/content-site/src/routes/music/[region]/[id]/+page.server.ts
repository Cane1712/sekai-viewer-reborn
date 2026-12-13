import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { loadAvailability } from "#lib/server/available-regions.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import { discordEmbedLabels as labels } from "#lib/server/discord-embed-labels.js";
import { parseMusicDetail, type MusicDetail } from "#lib/server/music-detail.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import { getMusicAssetServer, getMusicJacketAssetURL } from "#lib/assets/index.js";
import { createPageTitle } from "#lib/page-title.js";
import {
  buildCanonicalUrl,
  buildDiscordEmbedSeo,
  buildMusicDescription,
  buildMusicMetaLine,
  isDiscordCrawler,
  isSEOCrawler,
  resolveEmbedImageUrl,
  resolveSeoWithBudget,
  type DiscordEmbedSeo
} from "#lib/seo/discord-embed.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache, isNotFoundRender, skipPageCache } from "#lib/server/page-cache.js";

type RegionMusicLookup = {
  region: SupportedRegion;
  music: MusicDetail | null;
  exists: boolean;
  rawPayloadJson: string | null;
};

type MusicPayload = {
  music: MusicDetail | null;
  debugMusicJson: string | null;
  error: string | null;
};

const normalizeAvailableRegions = (payload: unknown): SupportedRegion[] => {
  if (Array.isArray(payload)) {
    return payload.filter(
      (region): region is SupportedRegion =>
        typeof region === "string" && supportedRegions.includes(region as SupportedRegion)
    );
  }

  const root =
    payload !== null && typeof payload === "object" ? (payload as Record<string, unknown>) : null;

  if (!root) {
    return [];
  }

  const toSupportedRegionList = (value: unknown): SupportedRegion[] => {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.filter(
      (region): region is SupportedRegion =>
        typeof region === "string" && supportedRegions.includes(region as SupportedRegion)
    );
  };

  const toSupportedRegionMap = (value: unknown): SupportedRegion[] => {
    const record =
      value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

    if (!record) {
      return [];
    }

    return supportedRegions.filter((region) => {
      const regionValue = record[region];
      if (regionValue === true) {
        return true;
      }

      const nested =
        regionValue !== null && typeof regionValue === "object"
          ? (regionValue as Record<string, unknown>)
          : null;

      return nested?.available === true || nested?.exists === true;
    });
  };

  for (const key of ["availableRegions", "regions"]) {
    const regions = toSupportedRegionList(root[key]);
    if (regions.length > 0) {
      return regions;
    }
  }

  for (const key of ["availability", "availableRegions", "regions"]) {
    const regions = toSupportedRegionMap(root[key]);
    if (regions.length > 0) {
      return regions;
    }
  }

  const dataNode =
    root.data !== null && typeof root.data === "object"
      ? (root.data as Record<string, unknown>)
      : null;

  if (dataNode) {
    const nestedRegions = normalizeAvailableRegions(dataNode);
    if (nestedRegions.length > 0) {
      return nestedRegions;
    }
  }

  return [];
};

const fetchMusicDetail = async (
  baseUrl: string,
  region: SupportedRegion,
  musicId: string,
  spoiler: boolean
): Promise<RegionMusicLookup> => {
  try {
    const response = await getMusicsByRegionByIdDetail({
      baseUrl,
      path: { region, id: musicId },
      query: { spoiler }
    });

    if (response.error) {
      return { region, music: null, exists: false, rawPayloadJson: null };
    }

    const data = response.data as Record<string, unknown> | null;
    const music = parseMusicDetail(data ?? {});
    return {
      region,
      music,
      exists: music !== null,
      rawPayloadJson: dev ? JSON.stringify(data, null, 2) : null
    };
  } catch {
    return { region, music: null, exists: false, rawPayloadJson: null };
  }
};

type MusicAvailability = {
  /** Regions for the region switch, always including the current one. */
  regions: SupportedRegion[];
  /**
   * Only `true` marks the song; `false` means JP also has it. `null` is unknown: JP data not
   * ready, or the lookup failed.
   */
  regionLimited: boolean | null;
};

// How long the link preview waits for availability before using the current region's jacket;
// well inside the preview budget (`DISCORD_SEO_BUDGET_MS`).
const SEO_AVAILABILITY_WAIT_MS = 1500;

// One availability request feeds both the region switch and the region-exclusive tag.
const fetchAvailability = async ({
  baseUrl,
  musicId,
  region,
  currentLookupPromise,
  onFailure
}: {
  baseUrl: string;
  musicId: string;
  region: SupportedRegion;
  currentLookupPromise: Promise<RegionMusicLookup>;
  /** Called when the availability request fails and the regions are guessed. */
  onFailure: () => void;
}): Promise<MusicAvailability> =>
  loadAvailability({
    lookup: currentLookupPromise,
    request: () => getMusicsRegionsByIdAvailability({ baseUrl, path: { id: musicId } }),
    onFailure,
    fallback: { regions: [region], regionLimited: null },
    build: (currentLookup, data) => {
      const detectedRegions = data === null ? [] : normalizeAvailableRegions(data);
      const reported: unknown = data?.regionLimited;
      const regionLimited = typeof reported === "boolean" ? reported : null;

      if (currentLookup.exists && !detectedRegions.includes(region)) {
        return { regions: [region, ...detectedRegions], regionLimited };
      }

      return {
        regions: detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions],
        regionLimited
      };
    }
  });

const fetchMusicPayload = async ({
  currentLookupPromise
}: {
  currentLookupPromise: Promise<RegionMusicLookup>;
}): Promise<MusicPayload> => {
  try {
    const currentLookup = await currentLookupPromise;

    return {
      music: currentLookup.music,
      debugMusicJson: dev ? currentLookup.rawPayloadJson : null,
      error: null
    };
  } catch {
    return { music: null, debugMusicJson: null, error: null };
  }
};

export const load: PageServerLoad = async ({ params, url, request, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const musicId = params.id;

  const region: SupportedRegion = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();

  const unitProfiles = await fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap);

  const currentLookupPromise = fetchMusicDetail(
    baseUrl,
    region,
    musicId,
    readSpoilerQuery(url.searchParams)
  );
  const availabilityPromise = fetchAvailability({
    baseUrl,
    musicId,
    region,
    currentLookupPromise,
    onFailure: () => skipPageCache(locals)
  });

  // Server-render the link preview, in the bundled English, for link-preview crawlers (no JS execution);
  // browsers keep the streaming path. The budget guard keeps slow upstream
  // responses from blowing Discord's 10s unfurl window.
  let seo: DiscordEmbedSeo | null = null;
  if (isSEOCrawler(request?.headers.get("user-agent"))) {
    // Availability only picks the jacket's bucket: a slow answer falls back to the current
    // region instead of dropping the whole preview.
    let availabilityTimer: ReturnType<typeof setTimeout> | undefined;
    const imageRegionsPromise = Promise.race([
      availabilityPromise.then((availability) => availability.regions),
      new Promise<SupportedRegion[]>((resolve) => {
        availabilityTimer = setTimeout(() => resolve([region]), SEO_AVAILABILITY_WAIT_MS);
      })
    ]).finally(() => clearTimeout(availabilityTimer));
    seo = await resolveSeoWithBudget(async () => {
      const [lookup, imageRegions] = await Promise.all([currentLookupPromise, imageRegionsPromise]);
      if (!lookup.music) {
        return null;
      }
      const music = lookup.music;
      return buildDiscordEmbedSeo({
        pageTitle: createPageTitle(music.title, labels.titleMusic),
        title: music.title,
        metaLine: buildMusicMetaLine(
          {
            title: music.title,
            composer: music.composer,
            arranger: music.arranger,
            lyricist: music.lyricist,
            creatorName: music.creatorArtist?.name
          },
          labels
        ),
        description: buildMusicDescription({
          title: music.title,
          composer: music.composer,
          arranger: music.arranger,
          lyricist: music.lyricist,
          creatorName: music.creatorArtist?.name
        }),
        imageUrl: resolveEmbedImageUrl(
          music.assetBundleName,
          (name) => getMusicJacketAssetURL(name, getMusicAssetServer(region, imageRegions)),
          url?.origin
        ),
        canonicalUrl: buildCanonicalUrl(url?.origin, url?.pathname, false),
        openLabel: labels.open,
        includeComponent: isDiscordCrawler(request?.headers.get("user-agent"))
      });
    });
  }

  const musicPayload = fetchMusicPayload({
    currentLookupPromise
  });
  // A failed request and a missing song both leave `music` null: neither is cached.
  if (Object.keys(unitProfiles).length === 0) skipPageCache(locals);
  await holdForPageCache(locals, [availabilityPromise, musicPayload], ([, payload]) =>
    isNotFoundRender(payload, "music")
  );

  return {
    musicId,
    region,
    regionLabel: regionLabels[region],
    seo,
    availability: availabilityPromise,
    musicPayload,
    unitProfiles
  };
};
