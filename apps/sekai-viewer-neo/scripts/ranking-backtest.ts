// Rolling-origin backtest of the event ranking forecast (src/lib/views/event/ranking-forecast.ts).
//
// For JP marathon and Cheerful Carnival events and a few ranks, it replays the forecast at 10, 25,
// 50, 75 and 90 % of each event using only the events that ended before it started, records
// e = ln(final ÷ forecast) and the straight line's error on the same cases, and writes the range
// the app shows (bounds of e that held about 80 % of finals out of sample, checked with a rolling
// origin) to src/lib/views/event/ranking-calibration.json.
//
//   npx tsx scripts/ranking-backtest.ts [--k=6] [--write]
//
// Graphs are cached in RANKING_CACHE_DIR (default: <tmp>/ranking-backtest-cache); finished events'
// graphs never change. At most four requests run at once.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  thinPoints,
  toEventSummary,
  toRankingPoints,
  trimTrailingSlashes,
  type EventSummary,
  type RankingPoint
} from "@platform/sekai-domain";
import { linearProjection } from "../src/lib/views/event/ranking-data.ts";
import {
  ANALOGUE_COUNT,
  analogueForecast,
  frameOf,
  MIN_BAND_CASES,
  pickAnalogues,
  recencyWeight,
  toShareCurve,
  type Calibration,
  type CalibrationRow
} from "../src/lib/views/event/ranking-forecast.ts";

const REGION = "jp";
const TYPES = ["marathon", "cheerful_carnival"] as const;
const RANKS = [10, 100, 1000, 5000, 10000];
const KNOTS = [0.1, 0.25, 0.5, 0.75, 0.9];
/** Points per graph, as the app thins them. */
const CHART_POINTS = 160;
const DAY_MS = 86_400_000;
/** Marathons tested: the last two years. JP has had no full Cheerful Carnival since 2024-05, so
 * every one with data is tested. Events from a year earlier serve as analogues only. */
const TEST_FROM = Date.now() - 730 * DAY_MS;
const POOL_FROM = TEST_FROM - 365 * DAY_MS;
const CONCURRENCY = 4;

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, "").split("=");
    return [key, value ?? "true"] as const;
  })
);
const K = Number(args.get("k") ?? ANALOGUE_COUNT);
const WRITE = args.has("write");

const trimBase = (value: string | undefined, fallback: string): string =>
  trimTrailingSlashes((value ?? fallback).trim());
const SEKAI_API = trimBase(process.env.SEKAI_API_BASE_URL, "https://api.sekai.best").replace(
  /\/api$/,
  ""
);
const MASTER_API = trimBase(
  process.env.SEKAI_MASTER_API_BASE_URL,
  "https://master-api.sekai.best/api/v1"
);
const CACHE_DIR = process.env.RANKING_CACHE_DIR ?? join(tmpdir(), "ranking-backtest-cache");

const getJson = async (url: string): Promise<unknown> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.json();
    } catch (caught) {
      if (attempt >= 3) throw caught;
      await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
    }
  }
};

const cached = async <T>(name: string, load: () => Promise<T>): Promise<T> => {
  const file = join(CACHE_DIR, name);
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    const value = await load();
    await writeFile(file, JSON.stringify(value));
    return value;
  }
};

/** Runs `tasks` at most `CONCURRENCY` at a time. */
const pool = async <T>(tasks: (() => Promise<T>)[]): Promise<T[]> => {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await (tasks[index] as () => Promise<T>)();
      done += 1;
      if (done % 50 === 0) console.error(`  ${done}/${tasks.length}`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
};

const loadEvents = async (): Promise<EventSummary[]> => {
  const events: EventSummary[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const body = (await cached(`events-${REGION}-${page}.json`, () =>
      getJson(
        `${MASTER_API}/events/${REGION}/list?page=${page}&page_size=100&sort_by=startAt&sort_order=desc`
      )
    )) as { items?: unknown[]; pagination?: { has_next?: boolean } };
    events.push(...(body.items ?? []).map(toEventSummary).filter((event) => event !== null));
    if (!body.pagination?.has_next) break;
  }
  return events;
};

/** A rank's full graph, as [time, score] pairs in the cache. */
const loadGraph = async (id: number, rank: number): Promise<RankingPoint[]> => {
  const pairs = await cached(`graph-${REGION}-${id}-${rank}.json`, async () =>
    toRankingPoints(
      await getJson(`${SEKAI_API}/event/${id}/rankings/graph?region=${REGION}&rank=${rank}`)
    ).map((point) => [point.at, point.score])
  );
  return pairs.map(([at, score]) => ({ at: at as number, score: score as number }));
};

type Case = {
  readonly type: string;
  readonly rank: number;
  readonly knot: number;
  readonly eventId: number;
  readonly start: number;
  readonly final: number;
  readonly forecast: number | null;
  readonly linear: number | null;
};

const quantile = (sorted: readonly number[], q: number): number => {
  if (sorted.length === 0) return Number.NaN;
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const left = sorted[low] as number;
  return left + ((sorted[high] as number) - left) * (position - low);
};
const round = (value: number, digits = 4): number => Number(value.toFixed(digits));
const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const pct = (value: number): string => `${(value * 100).toFixed(1)}%`;

/** How a knot's range of ln(final ÷ forecast) comes from its cases' errors (sorted). */
type Rule = {
  readonly name: string;
  readonly range: (sorted: readonly number[]) => [number, number];
};
const quantileRule = (q: number): Rule => ({
  name: `P${q * 100}–P${(1 - q) * 100}`,
  range: (sorted) => [quantile(sorted, q), quantile(sorted, 1 - q)]
});
/** P10–P90 with each side's distance from the median times `factor`. */
const scaledRule = (factor: number): Rule => ({
  name: `P10–P90 × ${factor}`,
  range: (sorted) => {
    const median = quantile(sorted, 0.5);
    return [
      median - factor * (median - quantile(sorted, 0.1)),
      median + factor * (quantile(sorted, 0.9) - median)
    ];
  }
});
const CANDIDATE_RULES: Rule[] = [
  quantileRule(0.1),
  quantileRule(0.075),
  quantileRule(0.05),
  ...[1.1, 1.2, 1.25, 1.3, 1.4, 1.5].map(scaledRule)
];
/**
 * The rule written to the table: the simplest one whose rolling coverage is 78–82 % for each
 * type (2026-12: P5–P95 held 82.0 % of marathon and 79.6 % of Cheerful Carnival finals, where
 * P10–P90 held only 72 % and 70 %).
 */
const BAND_RULE = CANDIDATE_RULES[2] as Rule;

const main = async (): Promise<void> => {
  await mkdir(CACHE_DIR, { recursive: true });
  const now = Date.now();
  const events = (await loadEvents()).filter((event) => {
    const frame = frameOf(event);
    return (
      frame !== null &&
      frame.end < now &&
      frame.end - frame.start >= 2 * DAY_MS &&
      TYPES.includes(event.eventType as (typeof TYPES)[number])
    );
  });
  const used = events.filter(
    (event) => event.eventType === "cheerful_carnival" || (frameOf(event)?.start ?? 0) >= POOL_FROM
  );
  const tested = used.filter(
    (event) => event.eventType === "cheerful_carnival" || (frameOf(event)?.start ?? 0) >= TEST_FROM
  );
  console.error(
    `${used.length} events (${tested.length} tested) × ${RANKS.length} ranks; cache ${CACHE_DIR}`
  );
  const graphs = new Map<string, RankingPoint[]>();
  await pool(
    used.flatMap((event) =>
      RANKS.map((rank) => async () => {
        graphs.set(`${event.id}/${rank}`, await loadGraph(event.id, rank));
      })
    )
  );

  const cases: Case[] = [];
  for (const event of tested) {
    const frame = frameOf(event);
    if (!frame) continue;
    const analogues = pickAnalogues(used, event, K);
    for (const rank of RANKS) {
      const full = graphs.get(`${event.id}/${rank}`) ?? [];
      const last = full.at(-1);
      if (!last || last.at < frame.end - DAY_MS / 48) continue;
      const curves = analogues.flatMap((analogue) => {
        const other = frameOf(analogue);
        const points = graphs.get(`${analogue.id}/${rank}`) ?? [];
        const curve = other
          ? toShareCurve(
              other,
              thinPoints(points, CHART_POINTS),
              recencyWeight(other.start, frame.start)
            )
          : null;
        return curve ? [curve] : [];
      });
      for (const knot of KNOTS) {
        const at = frame.start + knot * (frame.end - frame.start);
        const observed = thinPoints(
          full.filter((point) => point.at <= at),
          CHART_POINTS
        );
        if (observed.length < 2) continue;
        cases.push({
          type: event.eventType ?? "",
          rank,
          knot,
          eventId: event.id,
          start: frame.start,
          final: last.score,
          forecast: analogueForecast(observed, frame, curves, at)?.final ?? null,
          linear: linearProjection(observed, frame.end)?.at(-1)?.score ?? null
        });
      }
    }
  }

  // Each type, rank and knot's cases with both forecasts, oldest event first.
  type Scored = Case & { readonly forecast: number; readonly linear: number };
  const groups = new Map<string, { all: number; cases: Scored[]; errors: number[] }>();
  for (const type of TYPES) {
    for (const rank of RANKS) {
      for (const knot of KNOTS) {
        const group = cases
          .filter((item) => item.type === type && item.rank === rank && item.knot === knot)
          .sort((left, right) => left.start - right.start);
        const scored = group.filter(
          (item): item is Scored => item.forecast !== null && item.linear !== null && item.final > 0
        );
        groups.set(`${type}/${rank}/${knot}`, {
          all: group.length,
          cases: scored,
          errors: scored.map((item) => Math.log(item.final / item.forecast))
        });
      }
    }
  }

  // Out-of-sample coverage of a range rule: each case against the range its group's earlier
  // cases give (from the MIN_BAND_CASES-th on), pooled over the ranks of a type and knot.
  const rollingCoverage = (rule: Rule, type: string, knot: number): [number, number] => {
    let inside = 0;
    let judged = 0;
    for (const rank of RANKS) {
      const errors = groups.get(`${type}/${rank}/${knot}`)?.errors ?? [];
      errors.forEach((error, index) => {
        if (index < MIN_BAND_CASES) return;
        const [low, high] = rule.range(errors.slice(0, index).sort((left, right) => left - right));
        judged += 1;
        if (error >= low && error <= high) inside += 1;
      });
    }
    return [inside, judged];
  };

  console.log("Rolling coverage of candidate ranges (target 80 %):");
  console.log(
    `${"rule".padEnd(24)} ${TYPES.flatMap((type) => KNOTS.map((knot) => `${type.slice(0, 5)} ${knot * 100}%`.padStart(10))).join("")}  ${TYPES.map((type) => `${type.slice(0, 5)} all`.padStart(10)).join("")}`
  );
  for (const rule of CANDIDATE_RULES) {
    const cells = TYPES.flatMap((type) =>
      KNOTS.map((knot) => {
        const [inside, judged] = rollingCoverage(rule, type, knot);
        return (judged ? pct(inside / judged) : "-").padStart(10);
      })
    );
    const totals = TYPES.map((type) => {
      const [inside, judged] = KNOTS.map((knot) => rollingCoverage(rule, type, knot)).reduce(
        (sum, [a, b]) => [sum[0] + a, sum[1] + b],
        [0, 0]
      );
      return (judged ? pct(inside / judged) : "-").padStart(10);
    });
    console.log(
      `${(rule === BAND_RULE ? "* " : "  ") + rule.name.padEnd(22)} ${cells.join("")}  ${totals.join("")}`
    );
  }

  const rows: CalibrationRow[] = [];
  const lines: string[] = [];
  for (const type of TYPES) {
    for (const rank of RANKS) {
      const knots = KNOTS.flatMap((knot) => {
        const group = groups.get(`${type}/${rank}/${knot}`);
        if (!group || group.cases.length === 0) return [];
        const sorted = [...group.errors].sort((left, right) => left - right);
        const [low, high] = BAND_RULE.range(sorted);
        const mape = mean(
          group.cases.map((item) => Math.abs(item.forecast - item.final) / item.final)
        );
        const linearMape = mean(
          group.cases.map((item) => Math.abs(item.linear - item.final) / item.final)
        );
        lines.push(
          [
            type.padEnd(17),
            `T${rank}`.padEnd(7),
            `${knot * 100}%`.padEnd(4),
            `n=${String(group.cases.length).padEnd(3)}`,
            `fallback=${group.all - group.cases.length}`.padEnd(11),
            `MAPE ${pct(mape).padStart(6)} vs linear ${pct(linearMape).padStart(6)}`,
            `e p10 ${quantile(sorted, 0.1).toFixed(3)} p50 ${quantile(sorted, 0.5).toFixed(3)} p90 ${quantile(sorted, 0.9).toFixed(3)}`,
            `range ${low.toFixed(3)}…${high.toFixed(3)}`
          ].join("  ")
        );
        return [
          {
            progress: knot,
            low: round(low),
            high: round(high),
            n: group.cases.length,
            mape: round(mape),
            linearMape: round(linearMape)
          }
        ];
      });
      if (knots.length > 0) rows.push({ type, rank, knots });
    }
  }
  console.log(`\n${lines.join("\n")}`);

  console.log(`\nBy type and progress (all ranks), range "${BAND_RULE.name}":`);
  for (const type of TYPES) {
    for (const knot of KNOTS) {
      const scored = RANKS.flatMap((rank) => groups.get(`${type}/${rank}/${knot}`)?.cases ?? []);
      if (scored.length === 0) continue;
      const mape = mean(scored.map((item) => Math.abs(item.forecast - item.final) / item.final));
      const linearMape = mean(
        scored.map((item) => Math.abs(item.linear - item.final) / item.final)
      );
      const [inside, judged] = rollingCoverage(BAND_RULE, type, knot);
      console.log(
        `${type.padEnd(17)} ${`${knot * 100}%`.padEnd(4)} n=${String(scored.length).padEnd(4)} MAPE ${pct(mape).padStart(6)} vs linear ${pct(linearMape).padStart(6)}  rolling cover ${judged ? `${pct(inside / judged)} (${inside}/${judged})` : "-"}`
      );
    }
  }

  if (WRITE) {
    const calibration: Calibration & Record<string, unknown> = {
      region: REGION,
      generatedAt: new Date(now).toISOString().slice(0, 10),
      analogues: K,
      rows
    };
    const file = new URL("../src/lib/views/event/ranking-calibration.json", import.meta.url);
    await writeFile(file, `${JSON.stringify(calibration, null, 2)}\n`);
    console.error(`wrote ${file.pathname}`);
  }
};

await main();
