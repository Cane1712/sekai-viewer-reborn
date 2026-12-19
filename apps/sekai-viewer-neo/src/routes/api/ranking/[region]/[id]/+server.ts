import { error, json } from "@sveltejs/kit";
import { routeId, routeRegion } from "#lib/server/api.js";
import { loadRankingGraph } from "#lib/server/loaders/events.js";
import type { RequestHandler } from "./$types";

/** One rank's score over an event, for the ranking chart: the visitor picks the ranks. */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  const rank = Number(url.searchParams.get("rank"));
  if (!Number.isSafeInteger(rank) || rank <= 0 || rank > 1_000_000) error(400, "Bad rank");
  const points = await loadRankingGraph(fetch, region, id, rank);
  if (points === null) error(503, "Data is unavailable right now");
  setHeaders({ "cache-control": "public, max-age=300" });
  return json({ rank, points });
};
