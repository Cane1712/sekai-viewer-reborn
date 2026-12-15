import { describe, expect, it } from "vitest";
import { eventCardBonus, listBoostCards, type BoostCharacterUnit } from "./event-boost.js";

const units = new Map<number, BoostCharacterUnit>([
  [1, { id: 1, gameCharacterId: 1, unit: "light_sound" }],
  [21, { id: 21, gameCharacterId: 21, unit: "piapro" }],
  [27, { id: 27, gameCharacterId: 21, unit: "light_sound" }]
]);
// The first matching deck bonus counts, so the combined bonuses come first.
const deckBonuses = [
  { gameCharacterUnitId: 1, cardAttr: "cool", bonusRate: 50 },
  { gameCharacterUnitId: 1, cardAttr: null, bonusRate: 25 },
  { gameCharacterUnitId: 27, cardAttr: "cool", bonusRate: 50 },
  { gameCharacterUnitId: 27, cardAttr: null, bonusRate: 25 },
  { gameCharacterUnitId: null, cardAttr: "cool", bonusRate: 25 }
];
const card = (id: number, overrides: Partial<Parameters<typeof eventCardBonus>[1]> = {}) => ({
  id,
  characterId: 1,
  attr: "cool",
  rarityType: "rarity_4",
  supportUnit: "none",
  releaseAt: 0,
  ...overrides
});

describe("event card bonus", () => {
  it("adds the event card, deck and master rank bonuses", () => {
    expect(eventCardBonus(150, card(1), deckBonuses, units, 20)).toEqual({
      minBonus: 80,
      maxBonus: 95
    });
    // An older event uses the older master rank table.
    expect(eventCardBonus(100, card(1), deckBonuses, units, null)).toEqual({
      minBonus: 50,
      maxBonus: 65
    });
  });

  it("matches a virtual singer by support unit and adds the singer bonus without one", () => {
    const withUnit = card(2, { characterId: 21, supportUnit: "light_sound" });
    expect(eventCardBonus(150, withUnit, deckBonuses, units, null).minBonus).toBe(60);
    const plain = card(3, { characterId: 21, attr: "pure", supportUnit: "none" });
    // No deck bonus matches, but the singer bonus (15, plus 10 from event 135) applies.
    expect(eventCardBonus(150, plain, deckBonuses, units, null).minBonus).toBe(35);
    expect(eventCardBonus(120, plain, deckBonuses, units, null).minBonus).toBe(25);
  });

  it("lists cards out by the event end with at least +25%, best first", () => {
    const list = listBoostCards({
      eventId: 150,
      aggregateAt: 1000,
      cards: [
        card(1, { attr: "cute" }),
        card(2),
        card(3, { releaseAt: 2000 }),
        card(4, { characterId: 2, attr: "pure", rarityType: "rarity_1" })
      ],
      deckBonuses,
      characterUnits: units,
      eventCardRates: new Map()
    });
    expect(list.map((item) => [item.card.id, item.minBonus])).toEqual([
      [2, 60],
      [1, 35]
    ]);
  });
});
