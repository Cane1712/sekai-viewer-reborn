import { describe, expect, it } from "vitest";
import { cardMaxStats } from "./card-stats.js";

describe("cardMaxStats", () => {
  const powers = [
    { level: 1, performance: 100, technique: 90, stamina: 80 },
    { level: 60, performance: 1000, technique: 900, stamina: 800 }
  ];
  const episodes = [
    { bonus: { performance: 50, technique: 50, stamina: 50 } },
    { bonus: { performance: 100, technique: 100, stamina: 100 } }
  ];

  it("adds training and side story bonuses to the top level", () => {
    expect(cardMaxStats(powers, episodes, { performance: 10, technique: 20, stamina: 30 })).toEqual(
      {
        level: 60,
        performance: 1160,
        technique: 1070,
        stamina: 980,
        total: 3210
      }
    );
  });

  it("works without training and returns null without parameters", () => {
    expect(cardMaxStats(powers, [], null)?.total).toBe(2700);
    expect(cardMaxStats([], episodes, null)).toBeNull();
  });
});
