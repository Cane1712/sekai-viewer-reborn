import { json } from "@sveltejs/kit";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { loadCardOwnInfo } from "#lib/server/loaders/cards.js";
import type { RequestHandler } from "./$types";

/** A card for the owned sheet: its list look, the range of its copy and its side stories. */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const info = await withApi(() =>
    loadCardOwnInfo(masterApi(fetch), routeRegion(params.region), routeId(params.id))
  );
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(info);
};
