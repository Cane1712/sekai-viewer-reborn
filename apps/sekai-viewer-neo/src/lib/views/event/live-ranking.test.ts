import { describe, expect, it } from "vitest";
import type { RankingTier } from "#lib/server/loaders/events.js";
import { borderChanges, playerKeys, tierChanges } from "./live-ranking-changes.js";

const tier = (rank: number, score: number, name: string | null): RankingTier => ({
  rank,
  score,
  speed: null,
  name,
  card: null
});

describe("playerKeys", () => {
  it("follows names, counts repeated names and keys nameless places by rank", () => {
    expect(playerKeys([tier(1, 9, "Aoi"), tier(2, 8, "Aoi"), tier(3, 7, null)])).toEqual([
      "Aoi\u00001",
      "Aoi\u00002",
      "#3"
    ]);
  });
});

describe("tierChanges", () => {
  it("gives places gained or lost, new players and changed scores", () => {
    const before = [tier(1, 900, "Aoi"), tier(2, 800, "Ren"), tier(3, 700, "Mina")];
    const after = [tier(1, 950, "Ren"), tier(2, 900, "Aoi"), tier(3, 720, "Kai")];
    expect(Object.fromEntries(tierChanges(before, after))).toEqual({
      "Ren\u00001": { moved: 1, scored: true },
      "Aoi\u00001": { moved: -1, scored: false },
      "Kai\u00001": { moved: null, scored: true }
    });
  });
});

describe("borderChanges", () => {
  it("lists the borders whose score changed", () => {
    const before = [tier(100, 500, null), tier(200, 400, null)];
    const after = [tier(100, 520, null), tier(200, 400, null), tier(500, 300, null)];
    expect([...borderChanges(before, after)]).toEqual([100, 500]);
  });
});
