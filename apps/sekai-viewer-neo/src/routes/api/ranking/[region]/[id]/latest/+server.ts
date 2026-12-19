import { error, json } from "@sveltejs/kit";
import { toEventSummary } from "@platform/sekai-domain";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { loadEventRanking } from "#lib/server/loaders/events.js";
import type { RequestHandler } from "./$types";

/**
 * The latest ranking snapshot of a running event, for the live ranking's refresh: 204 when it is
 * no newer than `after` (the snapshot time the page has), 404 once the event is not running.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  const after = Number(url.searchParams.get("after"));
  if (!Number.isSafeInteger(after) || after <= 0) error(400, "Bad after");
  const api = masterApi(fetch);
  const event = toEventSummary(await withApi(() => api.get(`events/${region}/${id}`)));
  const now = Date.now();
  const end = event ? (event.aggregateAt ?? event.closedAt) : null;
  if (!event || end === null || now >= end) error(404, "Not running");
  const ranking = await loadEventRanking(fetch, api, region, event, now, after);
  if (ranking.status === "unavailable") error(503, "Data is unavailable right now");
  setHeaders({ "cache-control": "public, max-age=30" });
  return ranking.status === "unchanged" ? new Response(null, { status: 204 }) : json(ranking);
};
