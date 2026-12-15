// Reborn's soundtrack load always starts at page 1; this list can also open on a numbered page
// (`?page=`).
import { parseMysekaiSoundtrackListQuery } from "#content/lib/domain/mysekai.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import {
  fetchMysekaiSoundtrackFilters,
  fetchMysekaiSoundtrackListPage
} from "#content/lib/server/mysekai.js";
import { holdForPageCache } from "#content/lib/server/page-cache.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseMysekaiSoundtrackListQuery(url.searchParams);
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // Both stream; a failed request resolves to null so the page can show its error state.
  const catalogue = fetchMysekaiSoundtrackListPage(baseUrl, region, query, page).catch(() => null);
  const filters = fetchMysekaiSoundtrackFilters(baseUrl, region).catch(() => null);

  await holdForPageCache(locals, [catalogue, filters]);
  return { region, query, page, catalogue, filters };
};
