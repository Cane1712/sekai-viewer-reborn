import { error, json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { loadCompareEvents, type CompareQuery } from "#lib/server/loaders/ranking-compare.js";
import { MAX_COMPARE_EVENTS } from "#lib/views/event/compare-data.js";
import type { RequestHandler } from "./$types";

const positive = (value: string): number | null => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** The query: `?ids=1,2` (those events), `?like=1` (events like it) or `?q=` (by name). */
const parseQuery = (params: URLSearchParams): CompareQuery => {
  const ids = params.get("ids");
  if (ids !== null) {
    const list = ids.split(",").map(positive);
    if (list.length > MAX_COMPARE_EVENTS || list.some((id) => id === null)) error(400, "Bad ids");
    return { ids: list as number[] };
  }
  const like = params.get("like");
  if (like !== null) {
    const id = positive(like);
    if (id === null) error(400, "Bad event");
    return { like: id };
  }
  const q = params.get("q")?.trim() ?? "";
  if (q.length === 0 || q.length > 100) error(400, "Bad search");
  return { q };
};

/** Events to compare an event's cutoffs with (Event › Ranking › Compare). */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const query = parseQuery(url.searchParams);
  const events = await withApi(() =>
    loadCompareEvents(masterApi(fetch), region, query, Date.now())
  );
  setHeaders({ "cache-control": "public, max-age=300" });
  return json({ events });
};
