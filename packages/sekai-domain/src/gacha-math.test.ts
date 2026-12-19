import { describe, expect, it } from "vitest";
import {
  buildGachaPool,
  chanceAtLeastOne,
  guaranteedShares,
  guaranteeLevel,
  normalShares,
  pullTarget,
  rarityRank,
  shareBelow,
  simulatePulls,
  type GachaBehavior,
  type GachaRarityRate
} from "./index.js";

const rates: GachaRarityRate[] = [
  { rarity: "rarity_2", lotteryType: "normal", rate: 88.5 },
  { rarity: "rarity_3", lotteryType: "normal", rate: 8.5 },
  { rarity: "rarity_4", lotteryType: "normal", rate: 3 }
];

const behavior = (type: string, spinCount: number): GachaBehavior => ({
  id: 1,
  type,
  spinnable: "any",
  costType: "jewel",
  costQuantity: 300 * spinCount,
  costAssetBundleName: null,
  spinCount,
  executeLimit: null,
  groupId: null,
  priority: null
});

// A limited gacha as JP's 4073: 3 UP ★4 at weight 4,000,000, 422 other ★4 at 42,654, ★3 and ★2 at 1.
const meta = new Map<number, { id: number; rarity: string }>();
const entries: { cardId: number; weight: number }[] = [];
const add = (id: number, rarity: string, weight: number): void => {
  meta.set(id, { id, rarity });
  entries.push({ cardId: id, weight });
};
for (let i = 0; i < 3; i += 1) add(1 + i, "rarity_4", 4_000_000);
for (let i = 0; i < 422; i += 1) add(100 + i, "rarity_4", 42_654);
for (let i = 0; i < 200; i += 1) add(1000 + i, "rarity_3", 1);
for (let i = 0; i < 265; i += 1) add(2000 + i, "rarity_2", 1);
entries.push({ cardId: 99_999, weight: 1 });

describe("rarity shares", () => {
  it("ranks birthday cards as ★4", () => {
    expect(rarityRank("rarity_birthday")).toBe(4);
    expect(rarityRank("rarity_2")).toBe(2);
    expect(rarityRank("x")).toBe(0);
  });

  it("orders the normal shares from the highest rarity", () => {
    expect(normalShares(rates)).toEqual([
      { rarity: "rarity_4", share: 0.03 },
      { rarity: "rarity_3", share: 0.085 },
      { rarity: "rarity_2", share: 0.885 }
    ]);
  });

  it("finds the ten-pull guarantee", () => {
    expect(guaranteeLevel([behavior("normal", 1), behavior("over_rarity_3_once", 10)])).toBe(3);
    expect(guaranteeLevel([behavior("over_rarity_4_once", 1)])).toBe(0);
    expect(guaranteeLevel([behavior("over_rarity_4_once", 10)])).toBe(4);
  });

  it("takes the guarantee from the ten-pulls anyone can repeat, not a limited step", () => {
    const limited = { ...behavior("over_rarity_4_once", 10), executeLimit: 1 };
    expect(guaranteeLevel([behavior("over_rarity_3_once", 10), limited])).toBe(3);
    expect(guaranteeLevel([limited])).toBe(4);
  });

  it("moves the lower rarities' share to the guaranteed one", () => {
    const shares = guaranteedShares(normalShares(rates), 3) ?? [];
    expect(shares.map((rate) => [rate.rarity, Number(rate.share.toFixed(4))])).toEqual([
      ["rarity_4", 0.03],
      ["rarity_3", 0.97],
      ["rarity_2", 0]
    ]);
    expect(guaranteedShares(normalShares(rates), 0)).toBeNull();
  });
});

describe("buildGachaPool", () => {
  const pool = buildGachaPool(entries, meta, rates, [1, 2, 3], 3);

  it("gives each card its rarity's rate split by weight", () => {
    const up = pool.cards.find((card) => card.id === 1);
    const other = pool.cards.find((card) => card.id === 100);
    const total4 = 3 * 4_000_000 + 422 * 42_654;
    expect(up?.pickup).toBe(true);
    expect(up?.chance).toBeCloseTo((0.03 * 4_000_000) / total4, 12);
    expect(other?.chance).toBeCloseTo((0.03 * 42_654) / total4, 12);
    expect(pool.cards.reduce((sum, card) => sum + card.chance, 0)).toBeCloseTo(1, 10);
    expect(pool.unknown).toBe(1);
    expect(pool.rarities.map((rarity) => [rarity.rarity, rarity.count])).toEqual([
      ["rarity_4", 425],
      ["rarity_3", 200],
      ["rarity_2", 265]
    ]);
  });

  it("gives ★3 cards the guarantee share as a 10th card", () => {
    const card = pool.cards.find((item) => item.id === 1000);
    expect(card?.guaranteedChance).toBeCloseTo(0.97 / 200, 12);
  });
});

// The chance of none of a target in one ten-pull, by walking the pulls one by one.
const noneInTenByWalk = (q: number, qGuaranteed: number, below: number, qBelow: number) => {
  // State: no target yet, and whether every pull so far was below the guaranteed rarity.
  let allBelow = 1;
  let notAllBelow = 0;
  for (let pull = 0; pull < 9; pull += 1) {
    notAllBelow = notAllBelow * (1 - q) + allBelow * (1 - q - (below - qBelow));
    allBelow *= below - qBelow;
  }
  return allBelow * (1 - qGuaranteed) + notAllBelow * (1 - q);
};

describe("chanceAtLeastOne", () => {
  const pool = buildGachaPool(entries, meta, rates, [1, 2, 3], 3);
  const guarantee = { level: 3, below: shareBelow(pool.shares, 3) };

  it("is 1 − (1 − p)^n without a guarantee", () => {
    expect(
      chanceAtLeastOne({ chance: 0.01, guaranteedChance: 0.01, chanceBelow: 0 }, 100)
    ).toBeCloseTo(1 - 0.99 ** 100, 12);
  });

  it("follows the pulls of a guaranteed ten-pull for a ★4 UP", () => {
    const target = pullTarget(
      pool.cards.filter((card) => card.id === 1),
      3
    );
    const none = noneInTenByWalk(target.chance, target.guaranteedChance, guarantee.below, 0);
    expect(chanceAtLeastOne(target, 100, guarantee)).toBeCloseTo(1 - none ** 10, 12);
    // A ★4's guarantee share equals its normal share, so the guarantee changes nothing.
    expect(chanceAtLeastOne(target, 100, guarantee)).toBeCloseTo(
      1 - (1 - target.chance) ** 100,
      12
    );
  });

  it("follows the pulls of a guaranteed ten-pull for a ★3 card", () => {
    const target = pullTarget(
      pool.cards.filter((card) => card.id === 1000),
      3
    );
    const none = noneInTenByWalk(target.chance, target.guaranteedChance, guarantee.below, 0);
    expect(chanceAtLeastOne(target, 50, guarantee)).toBeCloseTo(1 - none ** 5, 12);
    expect(chanceAtLeastOne(target, 50, guarantee)).toBeGreaterThan(1 - (1 - target.chance) ** 50);
  });

  it("counts a ★2 target's part of the pulls below the guarantee", () => {
    const target = pullTarget(
      pool.cards.filter((card) => card.id === 2000),
      3
    );
    expect(target.chanceBelow).toBeCloseTo(target.chance, 12);
    const none = noneInTenByWalk(target.chance, 0, guarantee.below, target.chance);
    expect(chanceAtLeastOne(target, 10, guarantee)).toBeCloseTo(1 - none, 12);
  });
});

describe("simulatePulls", () => {
  const pool = buildGachaPool(entries, meta, rates, [1, 2, 3], 3);

  it("re-draws the 10th card from the guarantee rates", () => {
    // Every roll lands at the low end: ★2 for the nine pulls, then ★3 from the guarantee.
    const pulls = simulatePulls(pool, 10, () => 0.999);
    expect(pulls).toHaveLength(10);
    expect(pulls.slice(0, 9).every((card) => card.rarity === "rarity_2")).toBe(true);
    expect(pulls[9].rarity).toBe("rarity_3");
  });

  it("draws ★4 cards by weight", () => {
    const pulls = simulatePulls(pool, 1, () => 0);
    expect(pulls[0].id).toBe(1);
  });
});
