import { describe, expect, it } from "vitest";
import {
  COMPARE_DAY_MS as DAY,
  alignPoints,
  compareDomain,
  compareParam,
  compareTicks,
  parseCompareIds,
  parseCompareMode,
  parseCompareRank,
  scoreAt,
  shareOf
} from "./compare-data.js";

describe("compare URL", () => {
  it("keeps up to four distinct other events", () => {
    expect(parseCompareIds("3,3,7,x,-1,9,11,12,13", 9)).toEqual([3, 7, 11, 12]);
    expect(parseCompareIds(null, 1)).toEqual([]);
    expect(compareParam([3, 7])).toBe("3,7");
    expect(compareParam([])).toBeNull();
  });

  it("reads the time axis, since the start by default", () => {
    expect(parseCompareMode("left")).toBe("left");
    expect(parseCompareMode("nope")).toBe("start");
    expect(parseCompareMode(null)).toBe("start");
  });

  it("takes an offered rank, else T1000, else the first border", () => {
    expect(parseCompareRank("100", [10, 100, 1000])).toBe(100);
    expect(parseCompareRank("7", [10, 100, 1000])).toBe(1000);
    expect(parseCompareRank(null, [10, 100, 200, 500])).toBe(200);
    expect(parseCompareRank(null, [10])).toBe(10);
    expect(parseCompareRank(null, [])).toBeNull();
  });
});

describe("compare lines", () => {
  const period = { startAt: 1000, endAt: 1000 + 3 * DAY };
  const points = [
    { at: 500, score: 1 },
    { at: 1000 + DAY, score: 100 },
    { at: 1000 + 2 * DAY, score: 300 },
    { at: 1000 + 4 * DAY, score: 999 }
  ];

  it("measures from the start, or back from the end, within the event", () => {
    expect(alignPoints(points, period, "start")).toEqual([
      { at: DAY, score: 100 },
      { at: 2 * DAY, score: 300 }
    ]);
    expect(alignPoints(points, period, "left")).toEqual([
      { at: -2 * DAY, score: 100 },
      { at: -DAY, score: 300 }
    ]);
  });

  it("reads a score between points, and none outside the line", () => {
    const line = alignPoints(points, period, "start");
    expect(scoreAt(line, DAY)).toBe(100);
    expect(scoreAt(line, 1.5 * DAY)).toBe(200);
    expect(scoreAt(line, 0)).toBeNull();
    expect(scoreAt(line, 3 * DAY)).toBeNull();
  });

  it("spans the longest event, with a tick a day", () => {
    const short = { startAt: 0, endAt: 2 * DAY };
    expect(compareDomain([period, short], "start")).toEqual({ from: 0, to: 3 * DAY });
    expect(compareDomain([period, short], "left")).toEqual({ from: -3 * DAY, to: 0 });
    expect(compareTicks({ from: 0, to: 3 * DAY }, "start").map((tick) => tick.day)).toEqual([
      1, 2, 3, 4
    ]);
    expect(compareTicks({ from: -3 * DAY, to: 0 }, "left")).toEqual([
      { at: -3 * DAY, day: 3 },
      { at: -2 * DAY, day: 2 },
      { at: -DAY, day: 1 },
      { at: 0, day: 0 }
    ]);
  });

  it("says how far a score is from this event's", () => {
    expect(shareOf(120, 100)).toBeCloseTo(0.2);
    expect(shareOf(80, 100)).toBeCloseTo(-0.2);
    expect(shareOf(80, null)).toBeNull();
    expect(shareOf(80, 0)).toBeNull();
  });
});
