import type { GachaBehavior, GachaKind } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import type { NeoText } from "#lib/i18n/runtime.js";
import { behaviorCost, behaviorName, kindName, rarityColor } from "./gacha-labels.js";

const text = {
  t: (key: string) => key,
  f: (key: string, params: { count: number }) => `${key}:${params.count}`,
  locale: "en"
} as unknown as NeoText;

const behavior = (extra: Partial<GachaBehavior>): GachaBehavior =>
  ({
    type: "normal",
    spinCount: 1,
    executeLimit: null,
    costType: "jewel",
    costQuantity: 300,
    spinnable: "anytime",
    ...extra
  }) as unknown as GachaBehavior;

describe("rarityColor", () => {
  it("maps each rarity to its frame color", () => {
    expect(rarityColor("rarity_3")).toBe("#4f8fe0");
    expect(rarityColor("rarity_4")).toBe("#e3b33f");
    expect(rarityColor("rarity_birthday")).toBe("#f08fb4");
  });

  it("falls back to grey for unknown, null and undefined", () => {
    expect(rarityColor("rarity_9")).toBe("#9aa6a4");
    expect(rarityColor(null)).toBe("#9aa6a4");
    expect(rarityColor(undefined)).toBe("#9aa6a4");
  });
});

describe("kindName", () => {
  it.each([
    ["limited", "gacha.kind.limited"],
    ["colorful_festival", "gacha.kind.colorfulFestival"],
    ["bloom_festival", "gacha.kind.bloomFestival"],
    ["birthday", "gacha.kind.birthday"],
    ["unit_event", "gacha.kind.unitEvent"],
    ["collaboration", "gacha.kind.collaboration"],
    ["beginner", "gacha.kind.beginner"],
    ["gift", "gacha.kind.gift"],
    ["permanent", "gacha.kind.permanent"]
  ])("names %s", (kind, key) => {
    expect(kindName(text, kind as GachaKind)).toBe(key);
  });

  it("names any other kind Other", () => {
    expect(kindName(text, "mystery" as GachaKind)).toBe("gacha.kind.other");
  });
});

describe("behaviorName", () => {
  it("names the daily and weekly pulls by their type, whatever the spin count", () => {
    expect(behaviorName(text, behavior({ type: "once_a_day", spinCount: 10 }))).toBe(
      "gacha.cost.daily"
    );
    expect(behaviorName(text, behavior({ type: "once_a_week" }))).toBe("gacha.cost.weekly");
  });

  it("names a single pull and a ten-pull", () => {
    expect(behaviorName(text, behavior({ spinCount: 1 }))).toBe("gacha.cost.single");
    expect(behaviorName(text, behavior({ spinCount: 10 }))).toBe("gacha.cost.ten");
  });

  it("counts the pulls of other sizes", () => {
    expect(behaviorName(text, behavior({ spinCount: 11 }))).toBe("gacha.cost.pulls:11");
  });

  it("marks pulls with an execute limit, even a ten-pull", () => {
    expect(behaviorName(text, behavior({ spinCount: 10, executeLimit: 1 }))).toBe(
      "gacha.cost.limitedPulls:10"
    );
  });
});

describe("behaviorCost", () => {
  it("formats each currency", () => {
    expect(behaviorCost(text, behavior({ costType: "jewel", costQuantity: 3000 }))).toBe(
      "gacha.cost.crystals:3000"
    );
    expect(behaviorCost(text, behavior({ costType: "paid_jewel", costQuantity: 300 }))).toBe(
      "gacha.cost.paidCrystals:300"
    );
    expect(behaviorCost(text, behavior({ costType: "gacha_ticket", costQuantity: 1 }))).toBe(
      "gacha.cost.tickets:1"
    );
    expect(behaviorCost(text, behavior({ costType: "coin" as never, costQuantity: 5 }))).toBe(
      "gacha.cost.items:5"
    );
  });

  it("is free without a cost type", () => {
    expect(behaviorCost(text, behavior({ costType: null, costQuantity: null }))).toBe(
      "gacha.cost.free"
    );
  });

  it("is the pass for a colorful pass without a cost type", () => {
    expect(behaviorCost(text, behavior({ costType: null, spinnable: "colorful_pass" }))).toBe(
      "gacha.cost.pass"
    );
  });

  it("treats a missing quantity as 0", () => {
    expect(behaviorCost(text, behavior({ costType: "jewel", costQuantity: null }))).toBe(
      "gacha.cost.crystals:0"
    );
  });
});
