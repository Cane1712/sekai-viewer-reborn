import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchUnitProfiles } from "#lib/server/unit-profiles.js";
import { parseCharacterList, parseCharacterUnits } from "#lib/server/character-list.js";
import {
  aggregateGameCharactersByRegion,
  aggregateGameCharacterUnitsByRegion
} from "#lib/server/character-pages.js";
import type { PageServerLoad } from "./$types";
import { failedLoadFallback, failedWhenEmpty, holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, locals }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const catalogue = Promise.all([
    aggregateGameCharactersByRegion(baseUrl, region, "seq", "asc"),
    aggregateGameCharacterUnitsByRegion(baseUrl, region, "id", "asc"),
    fetchUnitProfiles(baseUrl, region)
      .then(failedWhenEmpty(locals))
      .catch(() => failedLoadFallback(locals, []))
  ])
    .then(([charactersResult, unitsResult, profiles]) => {
      if (charactersResult.loadFailed || unitsResult.loadFailed) {
        return { items: [], unitProfiles: {}, loadFailed: true as const };
      }
      const units = parseCharacterUnits(unitsResult.data);
      return {
        items: parseCharacterList(charactersResult.data, units),
        unitProfiles: Object.fromEntries(
          profiles.map((profile) => [profile.unit, profile.unitName])
        ),
        loadFailed: false as const
      };
    })
    .catch(() => ({ items: [], unitProfiles: {}, loadFailed: true as const }));
  catalogue.catch(() => {});
  await holdForPageCache(locals, [catalogue]);
  return { region, catalogue };
};
