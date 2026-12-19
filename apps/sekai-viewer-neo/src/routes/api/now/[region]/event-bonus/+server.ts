import { json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { loadCurrentEventBonus } from "#lib/server/loaders/current-bonus.js";
import type { RequestHandler } from "./$types";

/** The running event's bonus table (null when none runs), for the card layer's copy figures. */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const bonus = await withApi(() => loadCurrentEventBonus(masterApi(fetch), region));
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(bonus);
};
