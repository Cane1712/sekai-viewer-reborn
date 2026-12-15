// Reborn's load is not called: its query state lacks the title search, name sort, several
// filters and the "ongoing first" order. The list is filtered, sorted and paged on the server so
// the server render, numbered pages and infinite scroll agree.
import { normalizeRegion } from "#lib/i18n/region.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { failedWhenEmpty, holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";
import { parseGachaListQuery } from "#classic/gacha-list-query.js";
import { fetchGachaListPage } from "#classic/server/gacha-catalogue.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseGachaListQuery(url.searchParams);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // Both stream; a failed request resolves to null so the page can show its error state, and the
  // page is then not cached.
  const catalogue = fetchGachaListPage(baseUrl, region, query, page).catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, () => skipPageCache(locals))
    .then(failedWhenEmpty(locals))
    .catch(() => null);

  await holdForPageCache(locals, [catalogue, characters]);
  return { region, query, page, catalogue, characters };
};
