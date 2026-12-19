import { error, json } from "@sveltejs/kit";
import { objs, toEventSummary, type EventSummary } from "@platform/sekai-domain";
import { masterApi, optional, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { loadRankingGraph } from "#lib/server/loaders/events.js";
import calibration from "#lib/views/event/ranking-calibration.json";
import {
  frameOf,
  pickAnalogues,
  rankForecast,
  recencyWeight,
  toShareCurve,
  wantsAnalogues,
  type Calibration
} from "#lib/views/event/ranking-forecast.js";
import type { RequestHandler } from "./$types";

/**
 * One rank's forecast to the end of a running event, for the ranking chart: its graph and, when
 * analogues apply, the same rank's graphs of up to `ANALOGUE_COUNT` earlier events, fetched side
 * by side. 404 once the event is not running.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  const rank = Number(url.searchParams.get("rank"));
  if (!Number.isSafeInteger(rank) || rank <= 0 || rank > 1_000_000) error(400, "Bad rank");
  const api = masterApi(fetch);
  const event = toEventSummary(await withApi(() => api.get(`events/${region}/${id}`)));
  const target = event ? frameOf(event) : null;
  const now = Date.now();
  if (!event || !target || now < target.start || now >= target.end) error(404, "Not running");

  const list = wantsAnalogues(event, now)
    ? await optional(() =>
        api.get(`events/${region}/list`, {
          page: 1,
          page_size: 100,
          event_type: event.eventType,
          sort_by: "startAt",
          sort_order: "desc"
        })
      )
    : null;
  const analogues = pickAnalogues(
    objs(list?.items)
      .map(toEventSummary)
      .filter((item): item is EventSummary => item !== null),
    event
  );
  const [observed, ...graphs] = await Promise.all([
    loadRankingGraph(fetch, region, id, rank),
    ...analogues.map((analogue) => loadRankingGraph(fetch, region, analogue.id, rank))
  ]);
  if (observed === null) error(503, "Data is unavailable right now");
  const curves = analogues.flatMap((analogue, index) => {
    const frame = frameOf(analogue);
    const points = graphs[index];
    const curve =
      frame && points
        ? toShareCurve(frame, points, recencyWeight(frame.start, target.start))
        : null;
    return curve ? [curve] : [];
  });
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(
    rankForecast({
      rank,
      eventType: event.eventType,
      target,
      observed,
      curves,
      calibration: calibration as Calibration,
      now
    })
  );
};
