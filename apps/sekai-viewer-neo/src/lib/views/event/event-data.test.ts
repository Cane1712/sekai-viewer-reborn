import { describe, expect, it } from "vitest";
import { ownedBonusCards, pickTeam, type OwnedBonusCard } from "./event-data.js";

const card = (id: number, characterId: number | null, bonus: number): OwnedBonusCard =>
  ({
    id,
    characterId,
    bonus,
    rarity: "rarity_4",
    match: { kind: "full", rate: 50 }
  }) as unknown as OwnedBonusCard;

describe("pickTeam", () => {
  it("takes the five highest bonuses, one card per character", () => {
    const team = pickTeam([
      card(1, 21, 50),
      card(2, 21, 45),
      card(3, 1, 40),
      card(4, 2, 40),
      card(5, 3, 30),
      card(6, 4, 30),
      card(7, 5, 20)
    ]);
    expect(team.map((item) => item.id)).toEqual([1, 4, 3, 6, 5]);
  });
});

describe("ownedBonusCards", () => {
  it("counts the rarity bonus at the visitor's master rank", () => {
    const cards = [
      {
        id: 7,
        prefix: "",
        assetBundleName: null,
        attr: "cute",
        rarity: "rarity_4",
        characterId: 5,
        releaseAt: null,
        skillKind: null
      }
    ];
    const table = {
      deck: [{ characterId: 5, attr: "cute", unit: null, rate: 50 }],
      rarity: [
        { rarity: "rarity_4", masterRank: 0, rate: 10 },
        { rarity: "rarity_4", masterRank: 3, rate: 17.5 }
      ]
    };
    expect(ownedBonusCards(cards, [7], table, [])[0]?.bonus).toBe(60);
    expect(
      ownedBonusCards(cards, [7], table, [], false, { "7": { masterRank: 3 } })[0]?.bonus
    ).toBe(67.5);
  });
});
