import { json } from "@sveltejs/kit";
import { isUnitCode } from "@platform/sekai-domain";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { loadSongList } from "#lib/server/loaders/player.js";
import { parseLibraryQuery } from "#lib/views/library/library-query.js";
import { applySearch } from "#lib/views/library/search-apply.js";
import type { RequestHandler } from "./$types";

/**
 * Every released song a Library filter lists (`?unit=&q=&sort=&order=`, as the Library's), for
 * Play all: the Songs tab's query with its search text read, asked the way the tab asks it.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const asked = new URLSearchParams(url.searchParams);
  asked.set("cat", "songs");
  asked.delete("page");
  const query = applySearch(parseLibraryQuery(asked)).query;
  const songs = await withApi(() =>
    loadSongList(masterApi(fetch), region, {
      unit: isUnitCode(query.unit) ? query.unit : null,
      name: query.q || undefined,
      sortBy: query.sort?.key,
      sortOrder: query.sort?.order
    })
  );
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(songs);
};
