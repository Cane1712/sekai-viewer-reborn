// Reborn's load is not called: its query state knows only the id and release sorts and drops the
// title search.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import {
  failedLoadFallback,
  failedWhenEmpty,
  holdForPageCache,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#content/lib/server/unit-profiles.js";
import { parseCardListQueryState } from "#classic/card-list-query.js";
import { fetchClassicCardListPage } from "#classic/server/card-list-classic.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseCardListQueryState(url.searchParams);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // All stream; a failed request resolves to null (or empty) so the page can degrade, and the
  // page is then not cached.
  const incomplete = () => skipPageCache(locals);
  const catalogue = fetchClassicCardListPage(baseUrl, region, query, page, incomplete).catch(
    () => null
  );
  const characters = fetchMissionCharacterOptions(baseUrl, region, incomplete)
    .then(failedWhenEmpty(locals))
    .catch(() => null);
  const unitNames = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then(toUnitProfileMap)
    .catch((): Record<string, string> => failedLoadFallback(locals, {}));

  await holdForPageCache(locals, [catalogue, characters, unitNames]);
  return { region, query, page, catalogue, characters, unitNames };
};
