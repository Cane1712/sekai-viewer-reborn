import { describe, expect, it } from "vitest";
import {
  characterIdFromCardBundle,
  crystalsPerPull,
  exchangeCostFromSummary,
  gachaKind,
  gachaStatus,
  isPermanentEnd,
  toGacha,
  toGachaCardMeta,
  toGachaListItem
} from "./index.js";

// Shaped like `/gachas/jp/4073` (trimmed).
const rawGacha = {
  id: 4073,
  name: "Back to Backガチャ",
  gachaType: "ceil",
  assetbundleName: "ab_gacha_4073",
  startAt: 1796007600000,
  endAt: 1796957999000,
  gachaCeilItemId: 600,
  gachaCardRarityRates: [
    { cardRarityType: "rarity_2", lotteryType: "normal", rate: 88.5 },
    { cardRarityType: "rarity_3", lotteryType: "normal", rate: 8.5 },
    { cardRarityType: "rarity_4", lotteryType: "normal", rate: 3 }
  ],
  gachaBehaviors: [
    {
      id: 4242,
      gachaBehaviorType: "once_a_day",
      gachaSpinnableType: "any",
      costResourceType: "paid_jewel",
      costResourceQuantity: 100,
      executeLimit: 1,
      spinCount: 1
    },
    {
      id: 4245,
      gachaBehaviorType: "normal",
      costResourceType: "jewel",
      costResourceQuantity: 300,
      spinCount: 1
    },
    {
      id: 4246,
      gachaBehaviorType: "normal",
      costResourceType: "gacha_ticket",
      costResourceId: 1,
      costResourceAssetbundleName: "gacha_ticket",
      costResourceQuantity: 1,
      spinCount: 1
    },
    {
      id: 4247,
      gachaBehaviorType: "over_rarity_3_once",
      costResourceType: "jewel",
      costResourceQuantity: 3000,
      spinCount: 10
    }
  ],
  gachaDetails: [
    { cardId: 2, weight: 1, isWish: false },
    { cardId: 1501, weight: 4000000, isWish: false },
    { cardId: 1501, weight: 1, isWish: false },
    { cardId: 9, weight: 5, isWish: true },
    { cardId: 10, weight: 0, isWish: false }
  ],
  gachaPickups: [{ cardId: 1501 }, { cardId: 1501 }],
  gachaInformation: {
    summary:
      "「Back to Backガチャシール」を300枚消費して「Back to Backガチャ」のガチャシール交換所内のメンバーと交換できます。\n「Back to Backガチャシール」を10枚消費して「限定ガチャシール券」と交換できます。"
  }
};

describe("toGacha", () => {
  it("reads the gacha, its rates, costs, pool and pick-ups", () => {
    const gacha = toGacha(rawGacha);
    expect(gacha).toMatchObject({
      id: 4073,
      gachaType: "ceil",
      ceilItemId: 600,
      startAt: 1796007600000,
      pickupIds: [1501]
    });
    expect(gacha?.rates.map((rate) => rate.rate)).toEqual([88.5, 8.5, 3]);
    expect(gacha?.behaviors.map((behavior) => behavior.spinCount)).toEqual([1, 1, 1, 10]);
    expect(gacha?.behaviors.map((behavior) => behavior.costAssetBundleName)).toEqual([
      null,
      null,
      "gacha_ticket",
      null
    ]);
    // Wish entries and zero weights leave the normal pool; repeated cards add up.
    expect(gacha?.pool).toEqual([
      { cardId: 2, weight: 1 },
      { cardId: 1501, weight: 4000001 }
    ]);
  });

  it("rejects a value without an ID", () => {
    expect(toGacha({ name: "x" })).toBeNull();
    expect(toGachaListItem(null)).toBeNull();
  });
});

describe("gacha facts", () => {
  it("names the kind from the type and the pick-ups' supply", () => {
    expect(gachaKind("ceil", ["term_limited"])).toBe("limited");
    expect(gachaKind("ceil", ["normal", "colorful_festival_limited"])).toBe("colorful_festival");
    expect(gachaKind("ceil", ["birthday"])).toBe("birthday");
    expect(gachaKind("ceil", ["normal"])).toBe("permanent");
    expect(gachaKind("beginner", ["term_limited"])).toBe("beginner");
    expect(gachaKind("normal", [])).toBe("other");
  });

  it("knows the placeholder end and the status", () => {
    expect(isPermanentEnd(4102340399000)).toBe(true);
    expect(isPermanentEnd(1796957999000)).toBe(false);
    expect(gachaStatus(100, 200, 50)).toBe("upcoming");
    expect(gachaStatus(100, 200, 100)).toBe("ongoing");
    expect(gachaStatus(100, 200, 200)).toBe("ended");
  });

  it("reads the character from a card bundle name", () => {
    expect(characterIdFromCardBundle("res012_no058")).toBe(12);
    expect(characterIdFromCardBundle("res026_no001")).toBe(26);
    expect(characterIdFromCardBundle("res027_no001")).toBeNull();
    expect(characterIdFromCardBundle(null)).toBeNull();
  });

  it("reads card fields from a batch item", () => {
    expect(
      toGachaCardMeta({
        id: 2,
        prefix: "Leo/need",
        assetbundleName: "res001_no002",
        attr: "happy",
        rarityType: "rarity_2"
      })
    ).toEqual({
      id: 2,
      prefix: "Leo/need",
      assetBundleName: "res001_no002",
      attr: "happy",
      rarity: "rarity_2",
      characterId: 1
    });
  });

  it("reads the exchange cost from the summary", () => {
    expect(exchangeCostFromSummary(rawGacha.gachaInformation.summary)).toBe(300);
    expect(exchangeCostFromSummary("no exchange")).toBeNull();
    expect(exchangeCostFromSummary(null)).toBeNull();
    expect(exchangeCostFromSummary("シールを枚消費してメンバーと交換")).toBeNull();
    expect(exchangeCostFromSummary("シールを300枚消費して")).toBeNull();
    expect(exchangeCostFromSummary("A\nシールを50枚消費して、好きなメンバーと交換")).toBe(50);
  });

  it("takes the crystal price per pull from the regular ten-pull", () => {
    const gacha = toGacha(rawGacha);
    expect(crystalsPerPull(gacha?.behaviors ?? [])).toBe(300);
    expect(crystalsPerPull([])).toBeNull();
  });
});
