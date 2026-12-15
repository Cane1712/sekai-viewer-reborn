// Reborn's load is not called: the master API's filtered page cannot filter by the characters
// who talk at a fixture or by its blueprint and assembly flags, or sort by name, so the whole
// list is filtered on the server.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import { fetchMysekaiFixtureFilters } from "#content/lib/server/mysekai.js";
import { holdForPageCache, skipPageCache } from "#content/lib/server/page-cache.js";
import { parseClassicFixtureListQuery } from "#classic/mysekai-fixture-query.js";
import { fetchMysekaiFixtureListPage } from "#classic/server/mysekai-fixture-index.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseClassicFixtureListQuery(url.searchParams);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // All stream; a failed request resolves to null so the page can show its error state. A
  // failed or incomplete answer keeps the page out of the edge cache.
  const incomplete = () => skipPageCache(locals);
  const catalogue = fetchMysekaiFixtureListPage(baseUrl, region, query, page, incomplete).catch(
    () => null
  );
  const filters = fetchMysekaiFixtureFilters(baseUrl, region).catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, incomplete).catch(() => null);

  await holdForPageCache(locals, [catalogue, filters, characters]);
  return { region, query, page, catalogue, filters, characters };
};
