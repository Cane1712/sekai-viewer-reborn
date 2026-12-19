import { describe, expect, it } from "vitest";
import {
  continueReading,
  differs,
  highestIndex,
  latestCardOf,
  matchCards,
  ownedOrder,
  storyHref,
  storyParts,
  type MeCard
} from "./me-data.js";

const card = (id: number, characterId: number, rarity: string, releaseAt: number): MeCard => ({
  id,
  prefix: `Card ${id}`,
  assetBundleName: null,
  attr: "cool",
  rarity,
  characterId,
  releaseAt,
  skillKind: null
});

describe("me data", () => {
  it("links stored story keys to the reader", () => {
    expect(storyHref("jp", "event/12/3")).toBe("/story/jp/event/12-3");
    expect(storyHref("en", "card/45")).toBe("/story/en/card/45");
    expect(storyParts("event/12/3")).toEqual({ kind: "event", parts: ["12", "3"] });
  });

  it("continues the latest unfinished story", () => {
    expect(continueReading({})).toBeNull();
    const result = continueReading({
      a: { line: 3, total: 10, read: false, at: 1 },
      b: { line: 6, total: 10, read: false, at: 5 },
      c: { line: 10, total: 10, read: true, at: 9 }
    });
    expect(result).toMatchObject({ key: "b", percent: 60 });
  });

  it("matches cards by unit, rarity and left-out characters", () => {
    const cards = [
      card(1, 1, "rarity_4", 10),
      card(2, 2, "rarity_4", 10),
      card(3, 5, "rarity_4", 10),
      card(4, 1, "rarity_3", 10),
      card(5, 21, "rarity_4", 10),
      card(6, 1, "rarity_4", 99)
    ];
    const base = { units: ["light_sound"] as const, rarities: ["rarity_4"], excluded: [] };
    expect(matchCards(cards, { ...base, releasedBy: null }).map((c) => c.id)).toEqual([1, 2, 6]);
    expect(matchCards(cards, { ...base, releasedBy: 50 }).map((c) => c.id)).toEqual([1, 2]);
    expect(matchCards(cards, { ...base, excluded: [2], releasedBy: 50 }).map((c) => c.id)).toEqual([
      1
    ]);
    expect(matchCards(cards, { ...base, units: [], releasedBy: null })).toEqual([]);
    expect(
      matchCards(cards, { ...base, units: ["piapro"], releasedBy: null }).map((c) => c.id)
    ).toEqual([5]);
  });

  it("finds a character's newest released card", () => {
    const cards = [
      card(1, 1, "rarity_4", 10),
      card(2, 1, "rarity_3", 20),
      card(3, 1, "rarity_4", 99)
    ];
    expect(latestCardOf(cards, 1, 50)?.id).toBe(2);
    expect(latestCardOf(cards, 2, 50)).toBeNull();
  });

  it("orders owned cards: just added first, then newest", () => {
    const cards = [
      card(1, 1, "rarity_4", 10),
      card(2, 1, "rarity_4", 30),
      card(3, 1, "rarity_4", 20)
    ];
    expect(ownedOrder(cards, {}).map((c) => c.id)).toEqual([2, 3, 1]);
    expect(ownedOrder(cards, { 1: 5 }).map((c) => c.id)).toEqual([1, 2, 3]);
  });

  it("marks a single highest value and finds differences", () => {
    expect(highestIndex([3, 9, 4])).toBe(1);
    expect(highestIndex([9, 9, 4])).toBeNull();
    expect(highestIndex([5])).toBeNull();
    expect(highestIndex([null, 2, 1])).toBe(1);
    expect(differs(["a", "a"])).toBe(false);
    expect(differs(["a", "b"])).toBe(true);
  });
});
