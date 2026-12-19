import { json } from "@sveltejs/kit";
import { masterApi, routeRegion } from "#lib/server/api.js";
import { loadSongTitles, parseIds } from "#lib/server/loaders/me.js";
import type { RequestHandler } from "./$types";

/** The titles of the visitor's favorite songs (`?ids=1,2`). */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const ids = parseIds(url.searchParams.get("ids"), 1000);
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(await loadSongTitles(masterApi(fetch), region, ids));
};
