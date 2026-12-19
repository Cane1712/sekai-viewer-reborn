import type { EventSummary, RankingPoint } from "@platform/sekai-domain";
import { linearProjection } from "./ranking-data.js";

// The forecast of a running event's rank to its end, from progress-share analogues: earlier
// events of the same kind and length, each scaled to its own final score, aligned on the time
// from the start and, for the last 36 hours, on the time to the end (the final-day surge). The
// scale that best fits the last day of the running event to each analogue gives that analogue's
// final; their recency-weighted geometric mean is the forecast. Its range, meant to hold the
// final four times in five, comes from a backtest over history (`scripts/ranking-backtest.ts` →
// `ranking-calibration.json`), not from the analogues' spread. World Link events, events under 10 % done and ranks without enough
// analogues keep the straight line at the last day's speed (`linearProjection`).

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** The last hours of an event, aligned on the time to its end. */
export const END_ALIGN_MS = 36 * HOUR_MS;
/** The hours before those over which the alignment turns from the start to the end. */
export const BLEND_MS = 48 * HOUR_MS;
/** The span of the running event's own points fitted against each analogue. */
export const FIT_WINDOW_MS = 24 * HOUR_MS;
/** An analogue's weight halves every half year back. */
export const HALF_LIFE_MS = 182.5 * DAY_MS;
/** No forecast before this share of the event has passed. */
export const MIN_PROGRESS = 0.1;
/** No forecast while the analogues had less than this share of their final. */
export const MIN_SHARE = 0.01;
/** Analogues fetched per rank. */
export const ANALOGUE_COUNT = 6;
/** Fewer analogues than this keep the straight line. */
export const MIN_ANALOGUES = 3;
/** Analogues within a day of the event's length are preferred, within two allowed. */
const SIMILAR_MS = DAY_MS;
const MAX_LENGTH_GAP_MS = 2 * DAY_MS;
/** An analogue's graph must reach this close to its end. */
const COMPLETE_MS = HOUR_MS;
/** Points of the forecast path. */
const PATH_STEPS = 48;
/** A calibration knot needs this many backtest cases to give a range. */
export const MIN_BAND_CASES = 8;

/** The ranking period of an event: its start and the end of its ranking. */
export type EventFrame = { readonly start: number; readonly end: number };

export type ForecastEvent = Pick<
  EventSummary,
  "id" | "eventType" | "startAt" | "aggregateAt" | "closedAt"
>;

export const frameOf = (event: ForecastEvent): EventFrame | null => {
  const end = event.aggregateAt ?? event.closedAt;
  return event.startAt === null || end === null || end <= event.startAt
    ? null
    : { start: event.startAt, end };
};

/** The share of the ranking period passed at `at`, 0–1. */
export const progressOf = (frame: EventFrame, at: number): number =>
  Math.min(1, Math.max(0, (at - frame.start) / (frame.end - frame.start)));

/** Whether a forecast from analogues is tried: not for World Link or under 10 % done. */
export const wantsAnalogues = (event: ForecastEvent, now: number): boolean => {
  const frame = frameOf(event);
  return (
    frame !== null &&
    event.eventType !== null &&
    event.eventType !== "world_bloom" &&
    now < frame.end &&
    progressOf(frame, now) >= MIN_PROGRESS
  );
};

/**
 * The analogues of `target` among `events`: up to `count` that ended before it started, of its
 * type and within two days of its length, those within a day first, then the most recent.
 */
export const pickAnalogues = <T extends ForecastEvent>(
  events: readonly T[],
  target: ForecastEvent,
  count = ANALOGUE_COUNT
): T[] => {
  const frame = frameOf(target);
  if (frame === null || target.eventType === null || target.eventType === "world_bloom") return [];
  const length = frame.end - frame.start;
  return events
    .flatMap((event) => {
      const other = frameOf(event);
      if (other === null || event.id === target.id || event.eventType !== target.eventType) {
        return [];
      }
      const gap = Math.abs(other.end - other.start - length);
      if (other.end > frame.start || gap > MAX_LENGTH_GAP_MS) return [];
      return [{ event, similar: gap <= SIMILAR_MS, start: other.start }];
    })
    .sort((left, right) => Number(right.similar) - Number(left.similar) || right.start - left.start)
    .slice(0, count)
    .map((item) => item.event);
};

/** The score of `points` (by time) at `at`, joined by straight lines; flat past either end. */
export const valueAt = (points: readonly RankingPoint[], at: number): number => {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return 0;
  if (at <= first.at) return first.score;
  if (at >= last.at) return last.score;
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((points[middle] as RankingPoint).at <= at) low = middle;
    else high = middle;
  }
  const left = points[low] as RankingPoint;
  const right = points[high] as RankingPoint;
  if (right.at === left.at) return right.score;
  return left.score + ((right.score - left.score) * (at - left.at)) / (right.at - left.at);
};

/** A finished analogue: its period and its score as a share of its final (0 at its start, 1 at its end). */
export type ShareCurve = {
  readonly frame: EventFrame;
  readonly points: readonly RankingPoint[];
  readonly weight: number;
};

/** The weight of an analogue that started at `start` for an event that started at `targetStart`. */
export const recencyWeight = (start: number, targetStart: number): number =>
  0.5 ** (Math.max(0, targetStart - start) / HALF_LIFE_MS);

/**
 * An analogue's share curve: its points (never falling) over its final, the ones after its end
 * moved to the end. Null when the graph stops more than an hour short of the end or is empty.
 */
export const toShareCurve = (
  frame: EventFrame,
  points: readonly RankingPoint[],
  weight = 1
): ShareCurve | null => {
  const last = points.at(-1);
  if (!last || last.at < frame.end - COMPLETE_MS) return null;
  const scores: RankingPoint[] = [{ at: frame.start, score: 0 }];
  let top = 0;
  for (const point of points) {
    if (point.at <= frame.start) continue;
    top = Math.max(top, point.score);
    const at = Math.min(point.at, frame.end);
    if (scores.at(-1)?.at === at) scores.pop();
    scores.push({ at, score: top });
  }
  if (top <= 0) return null;
  return {
    frame,
    points: scores.map((point) => ({ at: point.at, score: point.score / top })),
    weight
  };
};

/**
 * The time of an analogue matching `at` of the target: the same time from the start, then, over
 * `BLEND_MS` before the last 36 hours, turning linearly into the same time to the end.
 */
export const alignedTime = (at: number, target: EventFrame, analogue: EventFrame): number => {
  const toEnd = target.end - at;
  const fromEnd = analogue.end - toEnd;
  const fromStart = analogue.start + (at - target.start);
  const blend = Math.min(1, Math.max(0, (toEnd - END_ALIGN_MS) / BLEND_MS));
  const aligned = fromEnd + blend * (fromStart - fromEnd);
  return Math.min(analogue.end, Math.max(analogue.start, aligned));
};

/** An analogue's share at `at` of the target. */
export const shareAt = (curve: ShareCurve, target: EventFrame, at: number): number =>
  valueAt(curve.points, alignedTime(at, target, curve.frame));

/**
 * The final that best fits the target's points of the last day before `now` to an analogue's
 * share (least squares through the origin, score = final × share); null when it can't.
 */
export const fitFinal = (
  observed: readonly RankingPoint[],
  target: EventFrame,
  curve: ShareCurve,
  now: number
): number | null => {
  let products = 0;
  let squares = 0;
  for (const point of observed) {
    if (point.at < now - FIT_WINDOW_MS || point.at > now) continue;
    const share = shareAt(curve, target, point.at);
    products += point.score * share;
    squares += share * share;
  }
  const final = products / squares;
  return squares > 0 && Number.isFinite(final) && final > 0 ? final : null;
};

export type AnalogueForecast = { readonly final: number; readonly path: RankingPoint[] };

/**
 * The forecast from analogues: the recency-weighted geometric mean of their fitted finals (never
 * below the current score), and the path to it along their weighted mean share, starting at the
 * last point. Null under 10 % done at `now`, below a 1 % mean share or with fewer than three fits.
 */
export const analogueForecast = (
  observed: readonly RankingPoint[],
  target: EventFrame,
  curves: readonly ShareCurve[],
  now: number
): AnalogueForecast | null => {
  const last = observed.at(-1);
  if (!last || last.at >= target.end || progressOf(target, now) < MIN_PROGRESS) return null;
  const fits = curves.flatMap((curve) => {
    const final = fitFinal(observed, target, curve, last.at);
    return final === null || curve.weight <= 0 ? [] : [{ curve, final }];
  });
  if (fits.length < MIN_ANALOGUES) return null;
  const total = fits.reduce((sum, fit) => sum + fit.curve.weight, 0);
  const meanShare = (at: number): number =>
    fits.reduce((sum, fit) => sum + fit.curve.weight * shareAt(fit.curve, target, at), 0) / total;
  const from = meanShare(last.at);
  const to = meanShare(target.end);
  if (from < MIN_SHARE || to <= from) return null;
  const mean = fits.reduce((sum, fit) => sum + fit.curve.weight * Math.log(fit.final), 0) / total;
  const final = Math.max(last.score, Math.round(Math.exp(mean)));
  const path = [last];
  for (let step = 1; step <= PATH_STEPS; step += 1) {
    const at = last.at + ((target.end - last.at) * step) / PATH_STEPS;
    const share = step === PATH_STEPS ? 1 : (meanShare(at) - from) / (to - from);
    const score = Math.round(last.score + (final - last.score) * share);
    path.push({ at, score: Math.max(path.at(-1)?.score ?? 0, score) });
  }
  return { final, path };
};

// ---- calibration (from the backtest) ----

export type CalibrationKnot = {
  /** Share of the event passed, 0–1. */
  readonly progress: number;
  /** Bounds of ln(final ÷ forecast) that held about 80 % of finals out of sample. */
  readonly low: number;
  readonly high: number;
  /** Backtest cases. */
  readonly n: number;
  /** Mean absolute percentage error of the forecast, and of the straight line on the same cases. */
  readonly mape: number;
  readonly linearMape: number;
};

export type CalibrationRow = {
  readonly type: string;
  readonly rank: number;
  readonly knots: readonly CalibrationKnot[];
};

export type Calibration = { readonly rows: readonly CalibrationRow[] };

/**
 * The range of ln(final ÷ forecast) for an event type, rank and progress: the row of the type
 * nearest the rank in log10, interpolated between its knots (flat past the first and last).
 * Null without a row or knots with enough cases.
 */
export const bandFor = (
  calibration: Calibration,
  type: string | null,
  rank: number,
  progress: number
): { readonly low: number; readonly high: number } | null => {
  const distance = (row: CalibrationRow): number =>
    Math.abs(Math.log10(row.rank) - Math.log10(Math.max(1, rank)));
  const row = calibration.rows
    .filter((item) => item.type === type && item.rank > 0)
    .sort((left, right) => distance(left) - distance(right))[0];
  const knots = (row?.knots ?? [])
    .filter((knot) => knot.n >= MIN_BAND_CASES)
    .sort((left, right) => left.progress - right.progress);
  const first = knots[0];
  const last = knots.at(-1);
  if (!first || !last) return null;
  if (progress <= first.progress) return { low: first.low, high: first.high };
  if (progress >= last.progress) return { low: last.low, high: last.high };
  const index = knots.findIndex((knot) => knot.progress >= progress);
  const right = knots[index] as CalibrationKnot;
  const left = knots[index - 1] as CalibrationKnot;
  const ratio = (progress - left.progress) / (right.progress - left.progress);
  return {
    low: left.low + (right.low - left.low) * ratio,
    high: left.high + (right.high - left.high) * ratio
  };
};

// ---- one rank's forecast ----

export type RankingForecast = {
  readonly rank: number;
  /** From the last point to the end. */
  readonly path: readonly RankingPoint[];
  /** Low and high ends of the range meant to hold the final four times in five. */
  readonly p10: number | null;
  readonly p50: number | null;
  readonly p90: number | null;
  readonly method: "analogue" | "linear";
};

/**
 * A rank's forecast: from analogues with its backtested range when they allow, else the straight
 * line at the last day's speed without a range. Every value is at least the current score.
 */
export const rankForecast = ({
  rank,
  eventType,
  target,
  observed,
  curves,
  calibration,
  now
}: {
  rank: number;
  eventType: string | null;
  target: EventFrame;
  observed: readonly RankingPoint[];
  curves: readonly ShareCurve[];
  calibration: Calibration;
  now: number;
}): RankingForecast => {
  const last = observed.at(-1);
  const forecast = analogueForecast(observed, target, curves, now);
  if (forecast === null || !last) {
    const path = linearProjection(observed, target.end) ?? [];
    return { rank, path, p10: null, p50: path.at(-1)?.score ?? null, p90: null, method: "linear" };
  }
  const band = bandFor(calibration, eventType, rank, progressOf(target, now));
  const bound = (value: number): number => Math.max(last.score, Math.round(value));
  return {
    rank,
    path: forecast.path,
    p10: band ? bound(forecast.final * Math.exp(band.low)) : null,
    p50: forecast.final,
    p90: band ? bound(forecast.final * Math.exp(band.high)) : null,
    method: "analogue"
  };
};

/**
 * Forecasts made consistent across ranks: none above the forecast of a higher place (a lower
 * rank number), path by path and value by value, and never below its own current score.
 */
export const monotoneForecasts = (forecasts: readonly RankingForecast[]): RankingForecast[] => {
  const sorted = [...forecasts].sort((left, right) => left.rank - right.rank);
  const fixed: RankingForecast[] = [];
  for (const forecast of sorted) {
    const above = fixed.at(-1);
    const floor = forecast.path[0]?.score ?? 0;
    if (!above || above.path.length === 0) {
      fixed.push(forecast);
      continue;
    }
    const cap = (value: number | null, limit: number | null): number | null =>
      value === null || limit === null ? value : Math.max(floor, Math.min(value, limit));
    fixed.push({
      ...forecast,
      path: forecast.path.map((point) => ({
        at: point.at,
        score: Math.max(floor, Math.min(point.score, valueAt(above.path, point.at)))
      })),
      p10: cap(forecast.p10, above.p10 ?? above.p50),
      p50: cap(forecast.p50, above.p50),
      p90: cap(forecast.p90, above.p90 ?? above.p50)
    });
  }
  return fixed;
};
