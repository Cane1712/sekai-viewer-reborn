// Plans how many plays of which songs reach an event-point target, from per-live yields that are
// already computed (event-points.ts). Repeats are always allowed. Every plan returned is optimal
// for its objective over the yields given; a request the exact solvers cannot settle within their
// bounds is refused, never approximated.
// Ported from apps/tools-site/src/lib/target-planner.ts (repeats only, no required songs); see
// docs/viewer-implementation/tools-site-target-planner.md.

import {
  searchLeastOvershootWithRepeats,
  type LeastOvershootBound,
  type LeastOvershootOutcome
} from "./event-plan-overshoot.js";
import { searchShortestTime, type ShortestTimeBound } from "./event-plan-time.js";

export type PlanObjective = "fewestPlays" | "leastOvershoot" | "shortestTime";

/** Targets and per-play yields are capped so every sum stays a safe integer. */
export const PLAN_MAX_TARGET = 100_000_000_000;
export const PLAN_MAX_PLAYS = 10_000;
/** Least overshoot tables sums below `target + largest yield` when this fits, else searches. */
const PLAN_MAX_SUM_SPAN = 5_000_000;
const PLAN_MAX_WORK = 50_000_000;
/** The longest a single live may take, in tenths of a second. */
const PLAN_MAX_LIVE_TIME = 1_000_000;

export type PlanYield = {
  /** Identifies the song (and difficulty) the plan names. */
  readonly key: string;
  /** Event points of one live. */
  readonly points: number;
  /** How long one live takes, in tenths of a second, waiting between lives included. */
  readonly time: number | null;
};

export type PlanRequest = {
  readonly yields: readonly PlanYield[];
  /** Points still needed. */
  readonly target: number;
  readonly objective: PlanObjective;
  /** Upper limit on the number of lives. */
  readonly maxPlays?: number;
};

export type PlanItem = { readonly key: string; readonly plays: number; readonly points: number };

export type EventPlan = {
  readonly status: "ready";
  readonly objective: PlanObjective;
  readonly items: readonly PlanItem[];
  readonly plays: number;
  readonly total: number;
  readonly overshoot: number;
  /** Total time in tenths of a second; null when a live played has no time. */
  readonly time: number | null;
};

export type PlanUnavailableReason =
  | "invalid-input"
  | "no-candidates"
  | "plays-limit"
  | "target-unreachable"
  | "needs-time"
  | "out-of-bounds";

export type PlanUnavailable = {
  readonly status: "unavailable";
  readonly reason: PlanUnavailableReason;
  readonly bound: LeastOvershootBound | ShortestTimeBound | null;
};

export type PlanResult = EventPlan | PlanUnavailable;

type Candidate = { key: string; order: number; y: number; time: number | null };

const isPositiveSafeInteger = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;

const unavailable = (
  reason: PlanUnavailableReason,
  bound: PlanUnavailable["bound"] = null
): PlanUnavailable => ({ status: "unavailable", reason, bound });

type Counts = ReadonlyMap<Candidate, number>;

const add = (counts: Map<Candidate, number>, candidate: Candidate, plays: number): void => {
  if (plays > 0) counts.set(candidate, (counts.get(candidate) ?? 0) + plays);
};

/**
 * Fewest plays: every play yields at most the largest yield, so ceil(need / largest) plays are
 * necessary, and (that many - 1) plays of the largest plus one play of the smallest sufficient
 * yield reach the target.
 */
const solveFewestPlays = (
  pool: readonly Candidate[],
  need: number,
  budget: number
): Counts | PlanUnavailable => {
  const best = pool.reduce((top, candidate) => (candidate.y > top.y ? candidate : top));
  const plays = Math.ceil(need / best.y);
  if (plays > budget) return unavailable("plays-limit");
  const remainder = need - (plays - 1) * best.y;
  const last = pool.reduce<Candidate | null>(
    (pick, candidate) =>
      candidate.y >= remainder && (pick === null || candidate.y < pick.y) ? candidate : pick,
    null
  ) as Candidate;
  const counts = new Map<Candidate, number>();
  add(counts, best, plays - 1);
  add(counts, last, 1);
  return counts;
};

const NO_PATH = 0xffffffff;

/** One song per distinct yield: equal yields are interchangeable, so the first stands in. */
const pickRepresentatives = (pool: readonly Candidate[]): Map<number, Candidate> => {
  const representative = new Map<number, Candidate>();
  for (const candidate of pool) {
    if (!representative.has(candidate.y)) representative.set(candidate.y, candidate);
  }
  return representative;
};

const fromSearch = (
  outcome: LeastOvershootOutcome,
  pool: readonly Candidate[]
): Counts | PlanUnavailable => {
  if (outcome.status === "plays-limit") return unavailable("plays-limit");
  if (outcome.status === "unreachable") return unavailable("target-unreachable");
  if (outcome.status === "exceeded") return unavailable("out-of-bounds", outcome.bound);
  const representative = pickRepresentatives(pool);
  const counts = new Map<Candidate, number>();
  for (const [value, plays] of outcome.playsByYield) {
    add(counts, representative.get(value) as Candidate, plays);
  }
  return counts;
};

/**
 * Least overshoot: unbounded-knapsack table of the fewest plays reaching each sum. Dropping any
 * play from a plan that overshoots by a full largest yield would still reach the target, so the
 * optimum lies below `need + largest yield`. Larger requests go to the deficit search.
 */
const solveLeastOvershoot = (
  pool: readonly Candidate[],
  need: number,
  budget: number
): Counts | PlanUnavailable => {
  const representative = pickRepresentatives(pool);
  const yields = [...representative.keys()].sort((left, right) => left - right);
  const span = need + (yields.at(-1) ?? 0);
  if (span > PLAN_MAX_SUM_SPAN || span * yields.length > PLAN_MAX_WORK) {
    return fromSearch(searchLeastOvershootWithRepeats(yields, need, budget), pool);
  }

  const fewestPlays = new Uint32Array(span).fill(NO_PATH);
  const choice = new Int32Array(span).fill(-1);
  fewestPlays[0] = 0;
  for (let sum = 1; sum < span; sum += 1) {
    let best = NO_PATH;
    for (let index = 0; index < yields.length; index += 1) {
      const amount = yields[index];
      if (amount > sum) break;
      const previous = fewestPlays[sum - amount];
      if (previous !== NO_PATH && previous + 1 < best) {
        best = previous + 1;
        choice[sum] = index;
      }
    }
    fewestPlays[sum] = best;
  }

  let found = -1;
  let reachable = false;
  for (let sum = need; sum < span; sum += 1) {
    const plays = fewestPlays[sum];
    if (plays === NO_PATH) continue;
    reachable = true;
    if (plays <= budget) {
      found = sum;
      break;
    }
  }
  if (found < 0) return unavailable(reachable ? "plays-limit" : "target-unreachable");

  const counts = new Map<Candidate, number>();
  for (let sum = found; sum > 0;) {
    const amount = yields[choice[sum]];
    add(counts, representative.get(amount) as Candidate, 1);
    sum -= amount;
  }
  return counts;
};

/** Shortest time: see event-plan-time.ts. */
const solveShortestTime = (
  pool: readonly Candidate[],
  need: number,
  budget: number
): Counts | PlanUnavailable => {
  const rows = pool.map((candidate) => ({ time: candidate.time as number, amount: candidate.y }));
  const outcome = searchShortestTime(rows, need, budget);
  if (outcome.status === "plays-limit") return unavailable("plays-limit");
  if (outcome.status === "exceeded") return unavailable("out-of-bounds", outcome.bound);
  return new Map([...outcome.playsByRow].map(([row, plays]) => [pool[row], plays]));
};

const buildPlan = (objective: PlanObjective, target: number, counts: Counts): EventPlan => {
  const items = [...counts.entries()]
    .sort(([left], [right]) => left.order - right.order)
    .map(([candidate, plays]) => ({ key: candidate.key, plays, points: candidate.y }));
  let plays = 0;
  let total = 0;
  let time: number | null = 0;
  for (const [candidate, count] of counts) {
    plays += count;
    total += candidate.y * count;
    time = time === null || candidate.time === null ? null : time + candidate.time * count;
  }
  return {
    status: "ready",
    objective,
    items,
    plays,
    total,
    overshoot: Math.max(0, total - target),
    time
  };
};

/** Plans the plays needed to reach `target` points; see the module note for guarantees. */
export const planEventTarget = (request: PlanRequest): PlanResult => {
  const { objective, target } = request;
  const maxPlays = request.maxPlays ?? PLAN_MAX_PLAYS;
  if (
    !isPositiveSafeInteger(target, PLAN_MAX_TARGET) ||
    !isPositiveSafeInteger(maxPlays, PLAN_MAX_PLAYS)
  ) {
    return unavailable("invalid-input");
  }
  const seen = new Set<string>();
  const pool: Candidate[] = [];
  for (const row of request.yields) {
    if (seen.has(row.key) || !isPositiveSafeInteger(row.points, PLAN_MAX_TARGET)) continue;
    const time = isPositiveSafeInteger(row.time, PLAN_MAX_LIVE_TIME) ? row.time : null;
    if (objective === "shortestTime" && time === null) continue;
    seen.add(row.key);
    pool.push({ key: row.key, order: pool.length, y: row.points, time });
  }
  if (pool.length === 0) {
    return unavailable(
      objective === "shortestTime" && request.yields.length > 0 ? "needs-time" : "no-candidates"
    );
  }

  let counts: Counts | PlanUnavailable;
  if (objective === "shortestTime") counts = solveShortestTime(pool, target, maxPlays);
  else if (objective === "fewestPlays") counts = solveFewestPlays(pool, target, maxPlays);
  else counts = solveLeastOvershoot(pool, target, maxPlays);
  return counts instanceof Map ? buildPlan(objective, target, counts) : (counts as PlanUnavailable);
};
