import { borderRanks, zoneOffset, type RankingPoint } from "@platform/sekai-domain";
import type { RankingTier } from "#lib/server/loaders/events.js";
import type { RankingForecast } from "./ranking-forecast.js";

// Event › Ranking in the browser: the chart's ranks (chosen by the visitor, kept in `?chart=`),
// their graphs (fetched on demand) and a projection to the end of a running event (a forecast
// from `/api/ranking/<region>/<id>/forecast`, or a straight line when that fails).

/** One line of the ranking chart. */
export type RankingSeries = { readonly rank: number; readonly points: readonly RankingPoint[] };

/** The most ranks the chart plots at once. */
export const MAX_CHART_RANKS = 5;
/** The places of the top 100 offered for the chart; every border is offered too. */
const TOP_CHART_RANKS = [1, 2, 3, 10, 20, 50, 100];

/** Points behind the place above (top 100 only), or null for the first or a missing place. */
export const gapAbove = (tiers: readonly RankingTier[], index: number): number | null => {
  const tier = tiers[index];
  const above = tiers[index - 1];
  if (!tier || !above || tier.rank > 100 || above.rank !== tier.rank - 1) return null;
  return above.score - tier.score;
};

/** The ranks the chart offers: a few of the top 100 and every border of the snapshot. */
export const chartRankOptions = (tiers: readonly RankingTier[]): number[] =>
  tiers.map((tier) => tier.rank).filter((rank) => rank > 100 || TOP_CHART_RANKS.includes(rank));

/** `?chart=` when the visitor cleared every rank. */
export const NO_CHART_RANKS = "none";

/**
 * The ranks of `?chart=` that are offered (at most `MAX_CHART_RANKS`); none after "Clear";
 * else the default ones.
 */
export const parseChartRanks = (value: string | null, options: readonly number[]): number[] => {
  if (value === NO_CHART_RANKS) return [];
  const chosen = [
    ...new Set(
      (value ?? "")
        .split(",")
        .map(Number)
        .filter((rank) => options.includes(rank))
    )
  ].slice(0, MAX_CHART_RANKS);
  if (chosen.length > 0) return chosen;
  return borderRanks.filter((rank) => options.includes(rank));
};

/** `chosen` with `rank` taken out, or added (dropping the earliest chosen past the limit). */
export const toggleChartRank = (chosen: readonly number[], rank: number): number[] => {
  if (chosen.includes(rank)) return chosen.filter((item) => item !== rank);
  return [...chosen, rank].slice(-MAX_CHART_RANKS);
};

/** `?chart=` for `chosen`: null for the default ranks, "none" for none. */
export const chartParam = (
  chosen: readonly number[],
  options: readonly number[]
): string | null => {
  if (chosen.length === 0) return NO_CHART_RANKS;
  const fallback = parseChartRanks(null, options);
  const same = chosen.length === fallback.length && chosen.every((rank) => fallback.includes(rank));
  return same ? null : chosen.join(",");
};

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The chart's time ranges (`?span=`): the whole event, or a window of this length. */
export const chartSpans = ["all", "3d", "1d", "6h"] as const;
export type ChartSpan = (typeof chartSpans)[number];
const spanMs: Readonly<Record<Exclude<ChartSpan, "all">, number>> = {
  "3d": 3 * DAY_MS,
  "1d": DAY_MS,
  "6h": 6 * HOUR_MS
};

/** The range in the URL, else the default: one day on phones, the whole event elsewhere. */
export const parseChartSpan = (value: string | null, phone: boolean): ChartSpan =>
  chartSpans.find((span) => span === value) ?? (phone ? "1d" : "all");

export type ChartWindow = { readonly from: number; readonly to: number };

/**
 * The part of the event the chart shows. A window keeps NOW at three quarters of its width while
 * the event runs (the forecast's next stretch stays in view), or ends at the event's end;
 * `shift` (ms, from dragging) moves it, kept inside the event. A window no shorter than the event
 * shows all of it.
 */
export const chartWindow = (
  frame: { start: number; end: number; now: number },
  span: ChartSpan,
  shift = 0
): ChartWindow & { readonly shift: number } => {
  const { start, end, now } = frame;
  const length = span === "all" ? Infinity : spanMs[span];
  if (length >= end - start) return { from: start, to: end, shift: 0 };
  const anchor = now > start && now < end ? now + length / 4 : end;
  const to = Math.min(end, Math.max(start + length, anchor + shift));
  // The shift that was applied, so a drag past either end does not build up.
  return { from: to - length, to, shift: to - anchor };
};

/**
 * The points of a line the window needs: those inside it and the nearest one on each side, so
 * the line runs to the plot's edges.
 */
export const pointsInWindow = <T extends { readonly at: number }>(
  points: readonly T[],
  window: ChartWindow
): T[] => {
  const first = points.findIndex((point) => point.at >= window.from);
  if (first === -1) return points.slice(-1);
  let last = first;
  while (last < points.length && points[last].at <= window.to) last += 1;
  return points.slice(Math.max(0, first - 1), Math.min(points.length, last + 1));
};

/**
 * Time ticks for a window: days from the event's start for a long one (as the whole event shows
 * them), every 6 h of `timeZone`'s clock (the visitor's by default) for about a day, every
 * hour for 6 h.
 */
export const timeTicks = (
  window: ChartWindow,
  start: number,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): { at: number; daily: boolean }[] => {
  const length = window.to - window.from;
  const daily = length > 2 * DAY_MS;
  const step = daily ? DAY_MS : length > 8 * HOUR_MS ? 6 * HOUR_MS : HOUR_MS;
  const offset = daily ? start : -zoneOffset(window.from, timeZone) * 60_000;
  const first = Math.ceil((window.from - offset) / step) * step + offset;
  const ticks: { at: number; daily: boolean }[] = [];
  for (let at = first; at <= window.to; at += step) ticks.push({ at, daily });
  return ticks;
};

/**
 * A straight line from the last point to `end` at the average speed of the last 24 hours (or
 * since the first point, if shorter); null without two points or once `end` has passed.
 */
export const linearProjection = (
  points: readonly RankingPoint[],
  end: number
): RankingPoint[] | null => {
  const last = points.at(-1);
  if (!last || points.length < 2 || end <= last.at) return null;
  const from = points.find((point) => point.at >= last.at - DAY_MS) ?? points[0];
  const base = from === last ? points.at(-2) : from;
  if (!base || base.at >= last.at) return null;
  const speed = (last.score - base.score) / (last.at - base.at);
  return [last, { at: end, score: Math.round(last.score + speed * (end - last.at)) }];
};

const graphs = new Map<string, Promise<RankingPoint[]>>();

/** One rank's graph from `/api/ranking`, fetched once per visit; a failure is retried next time. */
export const loadRankingGraph = (
  region: string,
  eventId: number,
  rank: number
): Promise<RankingPoint[]> => {
  const key = `${region}/${eventId}/${rank}`;
  let graph = graphs.get(key);
  if (!graph) {
    graph = fetch(`/api/ranking/${region}/${eventId}?rank=${rank}`, {
      headers: { accept: "application/json" }
    }).then(async (response) => {
      if (!response.ok) throw new Error(`${response.status}`);
      const body = (await response.json()) as { points?: RankingPoint[] };
      return body.points ?? [];
    });
    graph.catch(() => graphs.delete(key));
    graphs.set(key, graph);
  }
  return graph;
};

const forecasts = new Map<string, Promise<RankingForecast>>();

/**
 * One rank's forecast from `/api/ranking/…/forecast`, fetched once per visit; a failure is
 * retried next time.
 */
export const loadRankingForecast = (
  region: string,
  eventId: number,
  rank: number
): Promise<RankingForecast> => {
  const key = `${region}/${eventId}/${rank}`;
  let forecast = forecasts.get(key);
  if (!forecast) {
    forecast = fetch(`/api/ranking/${region}/${eventId}/forecast?rank=${rank}`, {
      headers: { accept: "application/json" }
    }).then(async (response) => {
      if (!response.ok) throw new Error(`${response.status}`);
      return (await response.json()) as RankingForecast;
    });
    forecast.catch(() => forecasts.delete(key));
    forecasts.set(key, forecast);
  }
  return forecast;
};

/** Grid lines up to `highest` at round steps (1, 2 or 5 × a power of ten), about four of them. */
export const scoreGrid = (highest: number): number[] => {
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
  const step = ([1, 2, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
  return Array.from({ length: Math.floor(highest / step) }, (_, index) => (index + 1) * step);
};
