import {
  resolveLive2dCatalogRouteData,
  toLive2dCatalogSummary
} from "#lib/live2d/catalog-route-data.js";
import {
  createLive2dCharacterOverrides,
  type Live2dCharacterOverride
} from "#lib/live2d/character-grouping.js";
import {
  createLive2dCharacterOptions,
  resolveLive2dCharacterData
} from "#lib/server/live2d-characters.js";
import type { Live2dCharacterOption } from "#lib/server/live2d-characters.js";
import { getLive2dCatalogUpstreamUrl } from "#lib/server/remote-asset.js";
import { normalizePrimaryRegion, type SupportedRegion } from "#lib/region-selection.svelte.js";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import type { PageServerLoad } from "./$types";

type Live2dCharacterPayload = {
  readonly characters: readonly Live2dCharacterOption[];
  readonly overrides: readonly Live2dCharacterOverride[];
};

const EMPTY_CHARACTER_PAYLOAD: Live2dCharacterPayload = { characters: [], overrides: [] };

export const _createLive2dCatalogPageLoad =
  (
    resolveCatalog: typeof resolveLive2dCatalogRouteData = resolveLive2dCatalogRouteData,
    resolveCharacters: typeof resolveLive2dCharacterData = resolveLive2dCharacterData
  ): PageServerLoad =>
  async ({ cookies, fetch, url }) => {
    // An explicit `?region=` wins; without one, the region chosen on any site.
    const region: SupportedRegion = normalizePrimaryRegion(
      url?.searchParams.get("region") ?? cookies?.get(SHARED_PREFERRED_REGION_COOKIE_NAME)
    );
    const routeData = resolveCatalog(fetch, getLive2dCatalogUpstreamUrl());
    // The page renders a few fields per model, so serialize the model list once
    // as a summary and stream only the character changes after resolution.
    const catalog = routeData.then(toLive2dCatalogSummary);
    const characters: Promise<Live2dCharacterPayload> = routeData.then(
      (routeData) => {
        if (routeData.status !== "ready") return EMPTY_CHARACTER_PAYLOAD;

        return Promise.resolve()
          .then(() => resolveCharacters(routeData.models, fetch, region))
          .then((resolution) => ({
            characters: resolution.characters,
            overrides: createLive2dCharacterOverrides(routeData.models, resolution.models)
          }))
          .catch(() => ({
            characters: createLive2dCharacterOptions(routeData.models),
            overrides: []
          }));
      },
      () => EMPTY_CHARACTER_PAYLOAD
    );

    // Keep the original rejections available to SvelteKit's streaming error
    // handling while preventing Node's unhandled-rejection warning.
    catalog.catch(() => {});
    characters.catch(() => {});

    return { track: "live2d" as const, catalog, characters };
  };

export const load: PageServerLoad = _createLive2dCatalogPageLoad();
