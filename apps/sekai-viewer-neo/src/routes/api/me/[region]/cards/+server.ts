import { json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { fetchAllCards } from "#lib/server/loaders/me.js";
import type { RequestHandler } from "./$types";

/** Every card of the region, for Me and the bulk-add layer (the visitor's data is local). */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const cards = await withApi(() => fetchAllCards(masterApi(fetch), routeRegion(params.region)));
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(cards);
};
