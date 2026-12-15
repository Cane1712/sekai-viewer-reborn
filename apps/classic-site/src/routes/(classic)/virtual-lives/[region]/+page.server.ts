// Reborn's load is not called: one page of the paged API at a time cannot put the ongoing lives
// first across the whole list, so every page is read and the one the URL asks for is streamed.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { holdForPageCache } from "#content/lib/server/page-cache.js";
import {
  fetchVirtualLiveCatalogue,
  queryVirtualLives
} from "#classic/server/virtual-live-catalogue.js";
import { parseVirtualLiveListQuery, VIRTUAL_LIVE_PAGE_SIZE } from "#classic/virtual-live-query.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseVirtualLiveListQuery(url.searchParams);
  // A failed request resolves to null so the page can show its error state, and the page is
  // then not cached.
  const catalogue = fetchVirtualLiveCatalogue(getMasterApiBaseUrl(), region, query.spoiler)
    .then((all) => queryVirtualLives(all, query, page, VIRTUAL_LIVE_PAGE_SIZE))
    .catch(() => null);

  await holdForPageCache(locals, [catalogue]);
  return { region, page, query, catalogue };
};
