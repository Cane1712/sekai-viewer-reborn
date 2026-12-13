import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMysekaiFixtureFilters, fetchMysekaiFixtureListPage } from "#lib/server/mysekai.js";
import { parseMysekaiFixtureListQuery } from "#lib/domain/mysekai.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseMysekaiFixtureListQuery(url.searchParams);
  const baseUrl = getMasterApiBaseUrl();
  // Both stream; a failed request resolves to null so the page can show its error state.
  const catalogue = fetchMysekaiFixtureListPage(baseUrl, region, query).catch(() => null);
  const filters = fetchMysekaiFixtureFilters(baseUrl, region).catch(() => null);

  await holdForPageCache(locals, [catalogue, filters]);
  return { region, query, catalogue, filters };
};
