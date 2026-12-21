import { describe, expect, it } from "vitest";
import {
  assumedDetail,
  detailRange,
  detailStats,
  fitDetail,
  levelCap,
  sideStories
} from "./card-detail.js";

const range = { top: 60, trainable: true, skillTop: 4, stories: 2 };
const powers = [
  { level: 50, performance: 100, technique: 100, stamina: 100 },
  { level: 60, performance: 200, technique: 200, stamina: 200 }
];
const episodes = [
  { bonus: { performance: 10, technique: 0, stamina: 0 } },
  { bonus: { performance: 0, technique: 20, stamina: 0 } }
];
const training = { performance: 1, technique: 1, stamina: 1 };

describe("card detail", () => {
  it("caps the level 10 lower untrained and takes a card without detail as fully raised", () => {
    expect(levelCap(range, false)).toBe(50);
    expect(levelCap(range, true)).toBe(60);
    expect(assumedDetail(range)).toEqual({
      level: 60,
      trained: true,
      masterRank: 0,
      skillLevel: 4,
      sideStories: 2
    });
  });

  it("keeps a detail inside the card's range", () => {
    expect(
      fitDetail({ level: 58, trained: false, masterRank: 9, skillLevel: 0, sideStories: 3 }, range)
    ).toEqual({ level: 50, trained: false, masterRank: 5, skillLevel: 1, sideStories: 2 });
  });

  it("adds training and the side stories read to the level's power", () => {
    const detail = { level: 60, trained: true, masterRank: 0, skillLevel: 1, sideStories: 1 };
    expect(detailStats(powers, episodes, training, [], detail)?.total).toBe(600 + 3 + 10);
    expect(
      detailStats(powers, episodes, training, [], { ...detail, level: 55, trained: false })?.total
    ).toBe(300 + 10);
  });

  it("adds what each master rank up to the card's own gives", () => {
    const ranks = [1, 2, 3, 4, 5].map((rank) => ({
      performance: rank,
      technique: rank * 10,
      stamina: rank * 100
    }));
    const detail = { level: 60, trained: false, masterRank: 2, skillLevel: 1, sideStories: 0 };
    expect(detailStats(powers, episodes, training, ranks, detail)).toEqual({
      performance: 203,
      technique: 230,
      stamina: 500,
      total: 933
    });
    expect(
      detailStats(powers, episodes, training, ranks, { ...detail, masterRank: 0 })?.total
    ).toBe(600);
    expect(
      detailStats(powers, episodes, training, ranks.slice(0, 1), { ...detail, masterRank: 5 })
        ?.total
    ).toBe(600 + 111);
  });
});

describe("detailRange and sideStories", () => {
  it("takes the top level from the power table, else the cap plus training", () => {
    const base = { maxLevel: 50, trainable: true, skillMaxLevel: 4, stories: 2 };
    expect(detailRange({ ...base, powerTop: 60 })).toEqual({
      top: 60,
      trainable: true,
      skillTop: 4,
      stories: 2
    });
    expect(detailRange({ ...base, powerTop: undefined }).top).toBe(60);
    expect(
      detailRange({
        powerTop: undefined,
        maxLevel: null,
        trainable: false,
        skillMaxLevel: undefined,
        stories: 0
      })
    ).toEqual({ top: 1, trainable: false, skillTop: 1, stories: 0 });
  });

  it("orders the side stories first part, second part and drops others", () => {
    const parts = [
      { id: 2, part: "second_part" },
      { id: 9, part: null },
      { id: 1, part: "first_part" }
    ];
    expect(sideStories(parts).map((episode) => episode.id)).toEqual([1, 2]);
    expect(sideStories([{ id: 3, part: "second_part" }])).toEqual([{ id: 3, part: "second_part" }]);
  });
});
