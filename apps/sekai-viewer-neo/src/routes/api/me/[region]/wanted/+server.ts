import { json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { parseIds } from "#lib/server/loaders/me.js";
import { loadWantedGachas } from "#lib/server/loaders/wanted.js";
import type { RequestHandler } from "./$types";

/** The running gachas that hold any of the visitor's wanted cards (`?ids=1,2`). */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const ids = parseIds(url.searchParams.get("ids"), 500);
  const gachas = await withApi(() => loadWantedGachas(masterApi(fetch), region, ids));
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(gachas);
};
