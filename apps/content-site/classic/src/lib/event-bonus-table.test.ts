import { describe, expect, it } from "vitest";
import {
  eventMasterRankColumns,
  eventRarityBonusRate,
  eventRarityRows
} from "./event-bonus-table.js";

const rates = [
  { cardRarityType: "rarity_birthday", masterRank: 0, bonusRate: 5 },
  { cardRarityType: "rarity_4", masterRank: 5, bonusRate: 25 },
  { cardRarityType: "rarity_4", masterRank: 0, bonusRate: 10 },
  { cardRarityType: "rarity_1", masterRank: 0, bonusRate: 0 },
  { cardRarityType: null, masterRank: 3, bonusRate: 1 }
];

describe("event bonus table", () => {
  it("orders rarities with birthday after four stars", () => {
    expect(eventRarityRows(rates)).toEqual(["rarity_1", "rarity_4", "rarity_birthday"]);
  });

  it("lists master ranks ascending without duplicates", () => {
    expect(eventMasterRankColumns(rates)).toEqual([0, 3, 5]);
  });

  it("reads one cell, null when the pair is missing", () => {
    expect(eventRarityBonusRate(rates, "rarity_4", 5)).toBe(25);
    expect(eventRarityBonusRate(rates, "rarity_1", 5)).toBeNull();
  });
});
