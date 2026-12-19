import { json } from "@sveltejs/kit";
import { MAX_COMPARE } from "#lib/local/local-data.js";
import { masterApi, routeRegion } from "#lib/server/api.js";
import { loadCompareCards, parseIds } from "#lib/server/loaders/me.js";
import type { RequestHandler } from "./$types";

/** The cards of Me › Compare (`?ids=1,2,3`), with their power. */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const ids = parseIds(url.searchParams.get("ids"), MAX_COMPARE);
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(await loadCompareCards(masterApi(fetch), region, ids));
};
