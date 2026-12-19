import { describe, expect, it } from "vitest";
import { clockWithSeconds, lastHourFraction, showsSeconds, urgencyLevel } from "./countdown.js";

const MIN = 60_000;
const HOUR = 60 * MIN;

describe("countdown", () => {
  it("presses harder as the end nears", () => {
    expect([25 * HOUR, 7 * HOUR, 5 * HOUR, 59 * MIN, 9 * MIN, 0].map(urgencyLevel)).toEqual([
      0, 0, 1, 2, 3, 0
    ]);
  });

  it("shows seconds under a day", () => {
    expect(showsSeconds(24 * HOUR)).toBe(false);
    expect(showsSeconds(24 * HOUR - 1)).toBe(true);
    expect(showsSeconds(0)).toBe(false);
    expect(clockWithSeconds(21 * HOUR + 4 * MIN + 9_999)).toBe("21:04:09");
  });

  it("drains the last hour's bar", () => {
    expect([2 * HOUR, 30 * MIN, 0].map(lastHourFraction)).toEqual([1, 0.5, 0]);
  });
});
