import { parseMysekaiSoundtrackListQuery } from "#lib/domain/mysekai.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  fetchMysekaiSoundtrackFilters,
  fetchMysekaiSoundtrackListPage
} from "#lib/server/mysekai.js";
import type { PageServerLoad } from "./$types";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseMysekaiSoundtrackListQuery(url.searchParams);
  const baseUrl = getMasterApiBaseUrl();
  // In page mode the address names the page to show.
  const requestedPage = readRequestedListPage(url, locals);
  // Both stream; a failed request resolves to null so the page can show its error state.
  const catalogue = fetchMysekaiSoundtrackListPage(baseUrl, region, query, requestedPage)
    .then(skipWhenPastLastPage(locals, requestedPage))
    .catch(() => null);
  const filters = fetchMysekaiSoundtrackFilters(baseUrl, region).catch(() => null);

  await holdForPageCache(locals, [catalogue, filters]);
  return { region, query, catalogue, filters };
};
