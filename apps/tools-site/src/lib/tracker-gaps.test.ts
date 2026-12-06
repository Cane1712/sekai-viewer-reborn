import { describe, expect, it } from "vitest";
import { getTrackerRankGaps } from "./tracker-gaps";

describe("getTrackerRankGaps", () => {
  it("measures each row against the nearest scored row above it", () => {
    expect(
      getTrackerRankGaps([
        { ladderRank: 1, score: 3_000 },
        { ladderRank: 2, score: 2_400 },
        { ladderRank: 3, score: null },
        { ladderRank: 10, score: 1_000 }
      ])
    ).toEqual([null, { aboveRank: 1, points: 600 }, null, { aboveRank: 2, points: 1_400 }]);
  });

  it("never reports a negative gap when scores are out of order", () => {
    expect(
      getTrackerRankGaps([
        { ladderRank: 1, score: 100 },
        { ladderRank: 2, score: 150 }
      ])
    ).toEqual([null, { aboveRank: 1, points: 0 }]);
  });

  it("reports a zero gap for tied scores", () => {
    expect(
      getTrackerRankGaps([
        { ladderRank: 4, score: 500 },
        { ladderRank: 5, score: 500 }
      ])
    ).toEqual([null, { aboveRank: 4, points: 0 }]);
  });

  it("returns an empty list for no rows", () => {
    expect(getTrackerRankGaps([])).toEqual([]);
  });
});
