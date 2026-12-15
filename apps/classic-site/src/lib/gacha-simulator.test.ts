import { describe, expect, it } from "vitest";
import {
  buildPools,
  cardProbabilityLines,
  formatProbability,
  guaranteedRarityRates,
  guaranteeLevelOf,
  hasRateChoiceRarity4,
  markNewCards,
  normalRarityRates,
  segmentRateRows,
  simulateDraw
} from "./gacha-simulator";

const rates = normalRarityRates([
  { cardRarityType: "rarity_2", rate: 88.5, lotteryType: "normal" },
  { cardRarityType: "rarity_4", rate: 3, lotteryType: "normal" },
  { cardRarityType: "rarity_3", rate: 8.5, lotteryType: "normal" },
  { cardRarityType: "rarity_1", rate: 0, lotteryType: "normal" },
  { cardRarityType: "rarity_4", rate: 6, lotteryType: "categorized_wish" }
]);

describe("gacha simulator", () => {
  it("keeps the normal rates, highest first, without empty rarities", () => {
    expect(rates).toEqual([
      { rarityType: "rarity_2", rate: 88.5 },
      { rarityType: "rarity_3", rate: 8.5 },
      { rarityType: "rarity_4", rate: 3 }
    ]);
  });

  it("computes classic's guaranteed rates", () => {
    expect(guaranteeLevelOf([{ gachaBehaviorType: "over_rarity_3_once" }])).toBe(3);
    expect(guaranteeLevelOf([{ gachaBehaviorType: "normal" }])).toBe(0);
    expect(guaranteedRarityRates(rates, 3)).toEqual([0, 97, 3]);
    expect(guaranteedRarityRates(rates, 4)).toEqual([0, 0, 100]);
    expect(guaranteedRarityRates(rates, 0)).toBeNull();
  });

  it("keeps the guaranteed rates at 100% whatever order the rates come in", () => {
    const inputs = [
      { cardRarityType: "rarity_2", rate: 80 },
      { cardRarityType: "rarity_3", rate: 8 },
      { cardRarityType: "rarity_4", rate: 12 }
    ];
    const byRarity = (level: number, order: number[]) => {
      const table = normalRarityRates(order.map((index) => inputs[index]!));
      const guaranteed = guaranteedRarityRates(table, level)!;
      return Object.fromEntries(table.map((rate, index) => [rate.rarityType, guaranteed[index]]));
    };
    for (const order of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0]
    ]) {
      const level3 = byRarity(3, order);
      expect(level3).toEqual({ rarity_2: 0, rarity_3: 88, rarity_4: 12 });
      expect(byRarity(4, order)).toEqual({ rarity_2: 0, rarity_3: 0, rarity_4: 100 });
    }
  });

  it("rolls only rarities that have a card to draw", () => {
    const pools = buildPools([
      { cardId: "2", weight: 1, rarityType: "rarity_3" },
      { cardId: "3", weight: 1, rarityType: "rarity_4" }
    ]);
    const result = simulateDraw(
      { gachaBehaviorType: "over_rarity_3_once", spinCount: 10 },
      rates,
      pools,
      () => 0
    );
    expect(result.counts).toEqual([0, 10, 0]);
    expect(result.cards).toHaveLength(10);
  });

  it("guarantees the tenth roll after nine rolls below the guaranteed rarity", () => {
    const pools = buildPools([
      { cardId: "1", weight: 1, rarityType: "rarity_2" },
      { cardId: "2", weight: 1, rarityType: "rarity_3" },
      { cardId: "3", weight: 1, rarityType: "rarity_4" }
    ]);
    // Always the lowest roll: rarity 2 unless the guarantee applies.
    const result = simulateDraw(
      { gachaBehaviorType: "over_rarity_3_once", spinCount: 10 },
      rates,
      pools,
      () => 0
    );
    expect(result.counts).toEqual([9, 1, 0]);
    expect(result.cards.map((card) => card.cardId)).toEqual([...Array(9).fill("1"), "2"]);

    const plain = simulateDraw(
      { gachaBehaviorType: "normal", spinCount: 10 },
      rates,
      pools,
      () => 0
    );
    expect(plain.counts).toEqual([10, 0, 0]);
  });

  it("leaves wish-only cards out of the normal pool", () => {
    const pools = buildPools([
      { cardId: "1", weight: 2, rarityType: "rarity_4", isWish: false },
      { cardId: "2", weight: 2, rarityType: "rarity_4", isWish: true },
      { cardId: "3", weight: 0, rarityType: "rarity_4", isWish: false }
    ]);
    expect(pools.get("rarity_4")?.map((card) => card.cardId)).toEqual(["1"]);
  });
});

describe("gacha simulator NEW badge and probability helpers", () => {
  it("marks only cards not drawn before, without changing the seen set it was given", () => {
    const seen = new Set(["2"]);
    const result = markNewCards([{ cardId: "1" }, { cardId: "2" }, { cardId: "1" }], seen);
    expect(result.cards.map((card) => card.isNew)).toEqual([true, false, false]);
    expect([...result.seen].sort()).toEqual(["1", "2"]);
    expect([...seen]).toEqual(["2"]);
    // The next draw keeps the session's memory.
    expect(markNewCards([{ cardId: "1" }], result.seen).cards[0]?.isNew).toBe(false);
  });

  it("groups the wish and selection-slot rates per segment, highest first", () => {
    expect(
      segmentRateRows([
        { cardRarityType: "rarity_4", rate: 3, lotteryType: "normal" },
        { cardRarityType: "rarity_3", rate: 2, lotteryType: " Categorized_Wish " },
        { cardRarityType: "rarity_4", rate: 6, lotteryType: "categorized_wish" },
        { cardRarityType: "rarity_4", rate: 0, lotteryType: "rate_choice_first" },
        { cardRarityType: "rarity_4", rate: 100, lotteryType: "rate_choice_first" },
        { cardRarityType: null, rate: 5, lotteryType: "rate_choice_second" },
        { cardRarityType: "rarity_2", rate: 50, lotteryType: null }
      ])
    ).toEqual([
      {
        lotteryType: "categorized_wish",
        rates: [
          { rarityType: "rarity_4", rate: 6 },
          { rarityType: "rarity_3", rate: 2 }
        ]
      },
      { lotteryType: "rate_choice_first", rates: [{ rarityType: "rarity_4", rate: 100 }] }
    ]);
  });

  it("shows the rate-choice note only for a 4-star selection-slot rate", () => {
    expect(
      hasRateChoiceRarity4([
        { cardRarityType: "rarity_4", rate: 50, lotteryType: "rate_choice_first" }
      ])
    ).toBe(true);
    expect(
      hasRateChoiceRarity4([
        { cardRarityType: "rarity_3", rate: 50, lotteryType: "rate_choice_first" },
        { cardRarityType: "rarity_4", rate: 6, lotteryType: "categorized_wish" }
      ])
    ).toBe(false);
  });

  it("formats probabilities as Reborn did", () => {
    expect(formatProbability(0.00005)).toBe("<0.0001%");
    expect(formatProbability(0)).toBe("0.0000%");
    expect(formatProbability(0.005)).toBe("0.0050%");
    expect(formatProbability(1.234)).toBe("1.23%");
  });

  it("lists a card's base, guaranteed, wish and selection-slot probabilities", () => {
    const guaranteed = guaranteedRarityRates(rates, 3);
    // Base probability plus the guaranteed share for a rarity at the guarantee level.
    expect(
      cardProbabilityLines(
        { rarityType: "rarity_3", isWish: false, probability: 0.1 },
        rates,
        guaranteed,
        3
      )
    ).toEqual({
      lines: [
        { lotteryType: null, text: "0.10%" },
        { lotteryType: "guaranteed", text: "1.14%" }
      ],
      diagnostic: null
    });
    // A wish card names its segment and has no guaranteed share.
    expect(
      cardProbabilityLines(
        { rarityType: "rarity_4", isWish: true, probability: 0.005 },
        rates,
        guaranteed,
        3
      ).lines
    ).toEqual([{ lotteryType: "categorized_wish", text: "0.0050%" }]);
    // Selection slots are listed by name after the base line; no guarantee under its level.
    expect(
      cardProbabilityLines(
        {
          rarityType: "rarity_2",
          isWish: false,
          probability: 0.2,
          probabilitySegments: [
            { lotteryType: "normal", probability: 0.2, conditional: false },
            { lotteryType: "rate_choice_first", probability: 50, conditional: true }
          ]
        },
        rates,
        guaranteed,
        3
      ).lines
    ).toEqual([
      { lotteryType: null, text: "0.20%" },
      { lotteryType: "rate_choice_first", text: "50.00%" }
    ]);
  });

  it("shows the diagnostic only when no probability resolves", () => {
    const card = { rarityType: "rarity_4", isWish: false, probability: null };
    expect(cardProbabilityLines({ ...card, diagnostic: "missing_weight" }, rates, null, 0)).toEqual(
      { lines: [], diagnostic: "missing_weight" }
    );
    expect(cardProbabilityLines({ ...card, diagnostic: "none" }, rates, null, 0).diagnostic).toBe(
      null
    );
  });
});
