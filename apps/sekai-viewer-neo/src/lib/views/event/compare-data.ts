import type { RankingPoint } from "@platform/sekai-domain";

// Event › Ranking › Compare in the browser: which events and rank are compared (kept in the
// view's URL: `?compare=12,34`, `?crank=1000`, `?cmode=left`), and each event's cutoff line laid
// on a shared time axis: time since its start, or time left to its end.

/** The most events compared with this one. */
export const MAX_COMPARE_EVENTS = 4;
/** Each compared event's mark, by its place in the URL. */
export const COMPARE_LETTERS = ["A", "B", "C", "D"] as const;
/** Each compared event's line pattern (SVG `stroke-dasharray`), by its place in the URL. */
export const COMPARE_DASHES = ["7 3", "2 3", "9 3 2 3", "4 4"] as const;

export type CompareMode = "start" | "left";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The compared events of `?compare=`: positive, without repeats or this event, at most four. */
export const parseCompareIds = (value: string | null, baseId: number): number[] =>
  [
    ...new Set(
      (value ?? "")
        .split(",")
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0 && id !== baseId)
    )
  ].slice(0, MAX_COMPARE_EVENTS);

/** `?compare=` for these events; null (no parameter) for none. */
export const compareParam = (ids: readonly number[]): string | null =>
  ids.length > 0 ? ids.join(",") : null;

export const parseCompareMode = (value: string | null): CompareMode =>
  value === "left" ? "left" : "start";

/** The compared rank of `?crank=` when offered; else T1000, else the first border offered. */
export const parseCompareRank = (
  value: string | null,
  options: readonly number[]
): number | null => {
  const asked = Number(value);
  if (options.includes(asked)) return asked;
  if (options.includes(1000)) return 1000;
  return options.find((rank) => rank > 100) ?? options[0] ?? null;
};

/** An event's period, in ms. */
export type ComparePeriod = { readonly startAt: number; readonly endAt: number };

/**
 * The points within the event, their `at` turned into the shared axis: ms since the start, or
 * (time left) ms before the end, which is negative.
 */
export const alignPoints = (
  points: readonly RankingPoint[],
  period: ComparePeriod,
  mode: CompareMode
): RankingPoint[] => {
  const origin = mode === "start" ? period.startAt : period.endAt;
  return points
    .filter((point) => point.at >= period.startAt && point.at <= period.endAt)
    .map((point) => ({ at: point.at - origin, score: point.score }));
};

/** The score at `at` on the line, between its points; null outside it. */
export const scoreAt = (points: readonly RankingPoint[], at: number): number | null => {
  const after = points.findIndex((point) => point.at >= at);
  if (after === -1) return null;
  const next = points[after];
  if (next.at === at) return next.score;
  const before = points[after - 1];
  if (!before) return null;
  const share = (at - before.at) / (next.at - before.at);
  return Math.round(before.score + share * (next.score - before.score));
};

/** The shared axis: from the start to the longest event's end, or from its length left to 0. */
export const compareDomain = (
  periods: readonly ComparePeriod[],
  mode: CompareMode
): { from: number; to: number } => {
  const longest = Math.max(DAY_MS, ...periods.map((period) => period.endAt - period.startAt));
  return mode === "start" ? { from: 0, to: longest } : { from: -longest, to: 0 };
};

/** One tick a day along the axis: `day` is the day it opens (1, 2…) or the days left (…2, 1, 0). */
export const compareTicks = (
  domain: { from: number; to: number },
  mode: CompareMode
): { at: number; day: number }[] => {
  const days = Math.floor((domain.to - domain.from) / DAY_MS);
  return Array.from({ length: days + 1 }, (_, index) =>
    mode === "start"
      ? { at: index * DAY_MS, day: index + 1 }
      : { at: (index - days) * DAY_MS, day: days - index }
  ).filter((tick) => tick.at >= domain.from && tick.at <= domain.to);
};

/** How far `value` is above (+) or below (−) `base`, as a share; null without a base. */
export const shareOf = (value: number, base: number | null): number | null =>
  base === null || base <= 0 ? null : value / base - 1;

export { DAY_MS as COMPARE_DAY_MS, HOUR_MS as COMPARE_HOUR_MS };
