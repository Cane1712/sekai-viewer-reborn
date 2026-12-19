import { fetchExtraPage } from "#lib/server/loaders/extra-library.js";
import { loadAll } from "#lib/server/loaders/find.js";
import { fetchLibraryPage } from "#lib/server/loaders/library.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import {
  parseAllQuery,
  parseLibraryQuery,
  parseLibraryTab
} from "#lib/views/library/library-query.js";
import { isExtraCategory, parseExtraQuery } from "#lib/views/extra/extra-query.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url, fetch }) => {
  const region = pageRegion(url);
  // MySekai, missions and news have their own conditions and loaders.
  const cat = url.searchParams.get("cat");
  if (isExtraCategory(cat)) {
    const query = parseExtraQuery(cat, url.searchParams);
    return {
      tab: cat,
      region,
      extra: await withApi(() => fetchExtraPage(masterApi(fetch), region, query))
    };
  }
  const tab = parseLibraryTab(url.searchParams);
  // All's sections stream in after the first paint.
  if (tab === "all") {
    return { tab, ...loadAll(masterApi(fetch), region, parseAllQuery(url.searchParams)) };
  }
  // Pages after the first load in the browser ("Show more"); the address never pages.
  const query = { ...parseLibraryQuery(url.searchParams), page: 1 };
  return {
    tab,
    region,
    query,
    page: await withApi(() => fetchLibraryPage(masterApi(fetch), region, query))
  };
};
