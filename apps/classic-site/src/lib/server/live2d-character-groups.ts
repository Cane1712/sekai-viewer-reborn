// Character names and ids for the Live2D catalogue browse dialog, asked for only when it opens so
// the picker's first paint never waits on the master API.
import {
  resolveLive2dCatalogRouteData,
  type Live2dCatalogResponseFetcher
} from "#media-lab/lib/live2d/catalog-route-data.js";
import {
  createLive2dCharacterOverrides,
  type Live2dCharacterOverride
} from "#media-lab/lib/live2d/character-grouping.js";
import {
  createLive2dCharacterOptions,
  resolveLive2dCharacterData,
  type Live2dCharacterOption
} from "#media-lab/lib/server/live2d-characters.js";
import { getLive2dCatalogUpstreamUrl } from "#media-lab/lib/server/remote-asset.js";
import { loadLive2dVersionCatalog } from "#classic/server/live2d-version-catalog.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";
import type { SupportedRegion } from "#media-lab/lib/region-selection.svelte.js";

export type Live2dCharacterGroupsPayload = {
  readonly characters: readonly Live2dCharacterOption[];
  readonly overrides: readonly Live2dCharacterOverride[];
};

/**
 * `partial`: the master API failed, so the characters carry ids, not names. `error`: the
 * catalogue failed and there are no groups.
 */
export type Live2dCharacterGroups = {
  readonly status: "ready" | "partial" | "error";
  readonly payload: Live2dCharacterGroupsPayload;
};

const FAILED: Live2dCharacterGroups = {
  status: "error",
  payload: { characters: [], overrides: [] }
};

const cache = createSwrCache<Live2dCharacterGroups>({
  freshMs: 30 * 60_000,
  staleMs: 6 * 60 * 60_000,
  failureMs: 60_000,
  maxEntries: 8,
  isFailure: (groups) => groups.status !== "ready"
});

export type Live2dCharacterGroupsDependencies = {
  resolveCatalog?: typeof resolveLive2dCatalogRouteData;
  resolveCharacters?: typeof resolveLive2dCharacterData;
  loadVersions?: typeof loadLive2dVersionCatalog;
};

/**
 * Names come from `region`'s master data. Never rejects: a catalog or master API failure answers
 * `error` with no groups or `partial` with ID-only names.
 */
export const loadLive2dCharacterGroups = async (
  fetcher: typeof fetch,
  region: SupportedRegion,
  {
    resolveCatalog = resolveLive2dCatalogRouteData,
    resolveCharacters = resolveLive2dCharacterData,
    loadVersions = loadLive2dVersionCatalog
  }: Live2dCharacterGroupsDependencies = {}
): Promise<Live2dCharacterGroups> => {
  try {
    return await cache.get(region, async () => {
      const routeData = await resolveCatalog(
        fetcher as Live2dCatalogResponseFetcher,
        getLive2dCatalogUpstreamUrl()
      );
      if (routeData.status !== "ready") return FAILED;
      // The browse dialog also lists the older versions; without them it groups the rest.
      const versions = await loadVersions(fetcher as Live2dCatalogResponseFetcher, {
        resolveCatalog
      });
      const models = [...routeData.models, ...(versions?.models.map(({ model }) => model) ?? [])];
      try {
        const resolution = await resolveCharacters(models, fetcher, region);
        return {
          status: "ready",
          payload: {
            characters: resolution.characters,
            overrides: createLive2dCharacterOverrides(models, resolution.models)
          }
        };
      } catch {
        return {
          status: "partial",
          payload: { characters: createLive2dCharacterOptions(models), overrides: [] }
        };
      }
    });
  } catch {
    return FAILED;
  }
};
