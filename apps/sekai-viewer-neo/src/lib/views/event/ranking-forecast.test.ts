import type { RankingPoint } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  alignedTime,
  analogueForecast,
  bandFor,
  fitFinal,
  frameOf,
  monotoneForecasts,
  pickAnalogues,
  rankForecast,
  recencyWeight,
  toShareCurve,
  valueAt,
  wantsAnalogues,
  type Calibration,
  type EventFrame,
  type ForecastEvent,
  type RankingForecast,
  type ShareCurve
} from "./ranking-forecast.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.parse("2026-12-01T06:00:00.000Z");
const frame: EventFrame = { start: T0, end: T0 + 8 * DAY };

/** Hourly points of `share(progress) × final` over `of`, up to `until` (default: the end). */
const hourly = (
  of: EventFrame,
  final: number,
  share: (progress: number) => number,
  until = of.end
): RankingPoint[] => {
  const points: RankingPoint[] = [];
  for (let at = of.start + HOUR; at <= until; at += HOUR) {
    points.push({ at, score: Math.round(final * share((at - of.start) / (of.end - of.start))) });
  }
  return points;
};
const linear = (progress: number): number => progress;
const curveOf = (share: (progress: number) => number, weight = 1): ShareCurve =>
  toShareCurve(frame, hourly(frame, 1_000_000, share), weight) as ShareCurve;

describe("valueAt", () => {
  const points = [
    { at: 0, score: 0 },
    { at: 10, score: 100 },
    { at: 20, score: 100 }
  ];
  it("joins points by straight lines and is flat past the ends", () => {
    expect(valueAt(points, 5)).toBe(50);
    expect(valueAt(points, 15)).toBe(100);
    expect(valueAt(points, -5)).toBe(0);
    expect(valueAt(points, 99)).toBe(100);
    expect(valueAt([], 5)).toBe(0);
  });
});

describe("frames and analogues", () => {
  const event = (
    id: number,
    eventType: string | null,
    startDay: number,
    days: number
  ): ForecastEvent => ({
    id,
    eventType,
    startAt: T0 + startDay * DAY,
    aggregateAt: T0 + (startDay + days) * DAY,
    closedAt: T0 + (startDay + days) * DAY + HOUR
  });
  const target = event(10, "marathon", 100, 8);

  it("reads the ranking period and the guard on progress and type", () => {
    expect(frameOf(target)).toEqual({ start: T0 + 100 * DAY, end: T0 + 108 * DAY });
    expect(frameOf({ ...target, aggregateAt: null, closedAt: null })).toBeNull();
    expect(wantsAnalogues(target, T0 + 100.5 * DAY)).toBe(false);
    expect(wantsAnalogues(target, T0 + 101 * DAY)).toBe(true);
    expect(wantsAnalogues({ ...target, eventType: "world_bloom" }, T0 + 104 * DAY)).toBe(false);
    expect(wantsAnalogues(target, T0 + 108 * DAY)).toBe(false);
  });

  it("picks earlier events of the type, a day's length apart first, then the most recent", () => {
    const events = [
      event(9, "marathon", 90, 4), // too short
      event(8, "marathon", 80, 7), // similar
      event(7, "cheerful_carnival", 70, 8), // other type
      event(6, "marathon", 60, 9.5), // within two days
      event(5, "marathon", 50, 8), // similar
      event(11, "marathon", 104, 8), // not ended before the target started
      event(4, "marathon", 40, 8) // similar
    ];
    expect(pickAnalogues(events, target, 3).map((item) => item.id)).toEqual([8, 5, 4]);
    expect(pickAnalogues(events, target, 6).map((item) => item.id)).toEqual([8, 5, 4, 6]);
    expect(pickAnalogues(events, { ...target, eventType: "world_bloom" })).toEqual([]);
  });

  it("weighs an analogue half as much every half year back", () => {
    expect(recencyWeight(T0, T0)).toBe(1);
    expect(recencyWeight(T0 - 182.5 * DAY, T0)).toBeCloseTo(0.5);
    expect(recencyWeight(T0 - 365 * DAY, T0)).toBeCloseTo(0.25);
  });
});

describe("toShareCurve", () => {
  it("divides by the final, keeps scores from falling and moves late points to the end", () => {
    const curve = toShareCurve(frame, [
      { at: T0 + DAY, score: 400 },
      { at: T0 + 2 * DAY, score: 300 },
      { at: T0 + 8 * DAY + 15 * 60_000, score: 1000 }
    ]);
    expect(curve?.points).toEqual([
      { at: T0, score: 0 },
      { at: T0 + DAY, score: 0.4 },
      { at: T0 + 2 * DAY, score: 0.4 },
      { at: T0 + 8 * DAY, score: 1 }
    ]);
  });

  it("is null for a graph that stops short of the end", () => {
    expect(toShareCurve(frame, [{ at: T0 + 7 * DAY, score: 1000 }])).toBeNull();
    expect(toShareCurve(frame, [])).toBeNull();
  });
});

describe("alignedTime", () => {
  const shorter: EventFrame = { start: T0 + 30 * DAY, end: T0 + 37 * DAY };

  it("is the same moment for an analogue of the same length", () => {
    const same: EventFrame = { start: T0 + 30 * DAY, end: T0 + 38 * DAY };
    for (const hours of [5, 100, 170, 190]) {
      expect(alignedTime(T0 + hours * HOUR, frame, same)).toBe(same.start + hours * HOUR);
    }
  });

  it("counts from the start early, to the end late, and blends between, without jumps", () => {
    // 100 h to go: from the start.
    expect(alignedTime(frame.end - 100 * HOUR, frame, shorter)).toBe(
      shorter.start + (8 * 24 - 100) * HOUR
    );
    // 20 h to go: to the end.
    expect(alignedTime(frame.end - 20 * HOUR, frame, shorter)).toBe(shorter.end - 20 * HOUR);
    // Halfway through the blend (60 h to go): midway between the two.
    const fromStart = shorter.start + (8 * 24 - 60) * HOUR;
    const fromEnd = shorter.end - 60 * HOUR;
    expect(alignedTime(frame.end - 60 * HOUR, frame, shorter)).toBe((fromStart + fromEnd) / 2);
    // Continuous and never going back, minute by minute.
    let previous = -Infinity;
    for (let at = frame.start; at <= frame.end; at += 60_000) {
      const aligned = alignedTime(at, frame, shorter);
      expect(aligned).toBeGreaterThanOrEqual(previous);
      if (previous > -Infinity) expect(aligned - previous).toBeLessThanOrEqual(2 * 60_000);
      previous = aligned;
    }
  });
});

describe("fitFinal", () => {
  it("is the least-squares scale of the last day's points to the share", () => {
    const observed = hourly(frame, 500_000, linear, T0 + 4 * DAY);
    const final = fitFinal(observed, frame, curveOf(linear), T0 + 4 * DAY);
    expect(final).toBeCloseTo(500_000, -1);
  });

  it("is null when the analogue has no share yet", () => {
    const observed = hourly(frame, 500_000, linear, T0 + DAY);
    expect(
      fitFinal(
        observed,
        frame,
        curveOf((p) => (p < 0.5 ? 0 : 1)),
        T0 + DAY
      )
    ).toBeNull();
  });
});

describe("analogueForecast", () => {
  const halfway = T0 + 4 * DAY;
  /** The forecast made at the last observed point. */
  const forecastOf = (observed: RankingPoint[], curves: ShareCurve[]) =>
    analogueForecast(observed, frame, curves, observed.at(-1)?.at ?? 0);

  it("ends at the analogues' final and starts at the last point, never falling", () => {
    const observed = hourly(frame, 600_000, linear, halfway);
    const forecast = forecastOf(observed, [curveOf(linear), curveOf(linear), curveOf(linear)]);
    expect(forecast?.final).toBeGreaterThan(599_000);
    expect(forecast?.final).toBeLessThan(601_000);
    expect(forecast?.path[0]).toEqual(observed.at(-1));
    expect(forecast?.path.at(-1)).toEqual({ at: frame.end, score: forecast?.final });
    const scores = forecast?.path.map((point) => point.score) ?? [];
    expect(scores).toEqual([...scores].sort((left, right) => left - right));
  });

  it("takes the weighted geometric mean of the analogues' finals", () => {
    const observed = hourly(frame, 600_000, linear, halfway);
    // A quarter of the share until 80 %, then the rest: four times the final.
    const slow = (p: number): number => (p <= 0.8 ? p / 4 : 0.2 + ((p - 0.8) / 0.2) * 0.8);
    const forecast = forecastOf(observed, [
      curveOf(linear),
      curveOf(linear),
      curveOf(slow),
      curveOf(slow)
    ]);
    expect((forecast?.final ?? 0) / 1_200_000).toBeCloseTo(1, 2);
    const weighted = forecastOf(observed, [
      curveOf(linear, 1),
      curveOf(linear, 1),
      curveOf(slow, 2)
    ]);
    // exp((ln 600k + ln 600k + 2 ln 2.4M) / 4) = 1.2M as well.
    expect((weighted?.final ?? 0) / 1_200_000).toBeCloseTo(1, 2);
  });

  it("keeps at least the current score", () => {
    const observed = hourly(frame, 600_000, linear, halfway);
    // Analogues at 99 % of their final over the last day: a fit below the current score.
    const early = (p: number): number =>
      p < 0.4 ? (p / 0.4) * 0.99 : 0.99 + ((p - 0.4) / 0.6) * 0.01;
    const forecast = forecastOf(observed, [curveOf(early), curveOf(early), curveOf(early)]);
    expect(forecast?.final).toBe(observed.at(-1)?.score);
  });

  it("is null under 10 % done, under a 1 % share or with fewer than three analogues", () => {
    const curves = [curveOf(linear), curveOf(linear), curveOf(linear)];
    expect(forecastOf(hourly(frame, 600_000, linear, T0 + 0.5 * DAY), curves)).toBe(null);
    expect(forecastOf(hourly(frame, 600_000, linear, halfway), curves.slice(1))).toBe(null);
    const tiny = (p: number): number => (p <= 0.5 ? p * 0.01 : 0.005 + ((p - 0.5) / 0.5) * 0.995);
    expect(
      forecastOf(hourly(frame, 600_000, linear, T0 + 2 * DAY), [
        curveOf(tiny),
        curveOf(tiny),
        curveOf(tiny)
      ])
    ).toBeNull();
  });
});

const calibration: Calibration = {
  rows: [
    {
      type: "marathon",
      rank: 100,
      knots: [
        { progress: 0.25, low: -0.2, high: 0.2, n: 20, mape: 0.1, linearMape: 0.2 },
        { progress: 0.5, low: -0.1, high: 0.1, n: 20, mape: 0.05, linearMape: 0.1 },
        { progress: 0.75, low: -0.5, high: 0.5, n: 3, mape: 0.05, linearMape: 0.1 }
      ]
    },
    {
      type: "marathon",
      rank: 1000,
      knots: [{ progress: 0.5, low: -0.3, high: 0.3, n: 20, mape: 0.1, linearMape: 0.2 }]
    }
  ]
};

describe("bandFor", () => {
  it("uses the row nearest the rank in log10 and interpolates between knots", () => {
    const between = bandFor(calibration, "marathon", 300, 0.375);
    expect(between?.low).toBeCloseTo(-0.15);
    expect(between?.high).toBeCloseTo(0.15);
    expect(bandFor(calibration, "marathon", 400, 0.5)).toEqual({ low: -0.3, high: 0.3 });
    expect(bandFor(calibration, "marathon", 10, 0.1)).toEqual({ low: -0.2, high: 0.2 });
  });

  it("skips knots with few cases and is null without a row", () => {
    expect(bandFor(calibration, "marathon", 100, 0.9)).toEqual({ low: -0.1, high: 0.1 });
    expect(bandFor(calibration, "cheerful_carnival", 100, 0.5)).toBeNull();
  });
});

describe("rankForecast", () => {
  const observed = hourly(frame, 600_000, linear, T0 + 4 * DAY);
  const curves = [curveOf(linear), curveOf(linear), curveOf(linear)];

  it("gives the analogue forecast with its backtested range", () => {
    const forecast = rankForecast({
      rank: 100,
      eventType: "marathon",
      target: frame,
      observed,
      curves,
      calibration,
      now: T0 + 4 * DAY
    });
    expect(forecast.method).toBe("analogue");
    const p50 = forecast.p50 ?? 0;
    expect(forecast.p10).toBe(Math.round(p50 * Math.exp(-0.1)));
    expect(forecast.p90).toBe(Math.round(p50 * Math.exp(0.1)));
  });

  it("falls back to the straight line without a range", () => {
    const forecast = rankForecast({
      rank: 100,
      eventType: "world_bloom",
      target: frame,
      observed,
      curves: [],
      calibration,
      now: T0 + 4 * DAY
    });
    expect(forecast).toMatchObject({ method: "linear", p10: null, p90: null });
    expect(forecast.p50).toBeCloseTo(600_000, -3);
    expect(forecast.path.at(-1)?.at).toBe(frame.end);
  });
});

describe("monotoneForecasts", () => {
  const forecast = (rank: number, from: number, to: number, range = 0.1): RankingForecast => ({
    rank,
    path: [
      { at: T0, score: from },
      { at: T0 + DAY, score: to }
    ],
    p10: Math.round(to * (1 - range)),
    p50: to,
    p90: Math.round(to * (1 + range)),
    method: "analogue"
  });

  it("caps a rank by the place above it, but not below its own score", () => {
    const fixed = monotoneForecasts([forecast(1000, 90, 300), forecast(100, 100, 200)]);
    expect(fixed.map((item) => item.rank)).toEqual([100, 1000]);
    expect(fixed[1]?.path).toEqual([
      { at: T0, score: 90 },
      { at: T0 + DAY, score: 200 }
    ]);
    expect(fixed[1]).toMatchObject({ p10: 180, p50: 200, p90: 220 });
    const floored = monotoneForecasts([forecast(10, 100, 120), forecast(100, 110, 400)]);
    expect(floored[1]?.path[0]?.score).toBe(110);
  });

  it("leaves forecasts already in order alone", () => {
    const ordered = [forecast(10, 300, 900), forecast(100, 100, 400)];
    expect(monotoneForecasts(ordered)).toEqual(ordered);
  });
});
