import { describe, expect, it } from "vitest";
import {
  cardParamsAtLevel,
  cardPowers,
  defaultCardState,
  getAreaItemBonus,
  getCardEventBonus,
  getCardSkillRate,
  getCharacterRankBonus,
  getEventBonusRate,
  getHonorBonus,
  getPureTeamPower,
  getTeamSkillRates,
  migrateSavedTeam,
  rarityNumber,
  showsTrainedArt,
  soloSkillSlots
} from "./team-calc.js";
import type { TeamBuilderCardDetail, TeamBuilderEventData, TeamCardState } from "./types.js";

/** Parameters at one level only; the formulas read nothing else. */
const paramsAt = (level: number, values: [number, number, number]) =>
  values.map((value) => {
    const list = Array.from({ length: level }, () => 0);
    list[level - 1] = value;
    return list;
  }) as [number[], number[], number[]];

// Values read from the JP master tables (cards, cardEpisodes, skills) on 2026-12-10.
const card4: TeamBuilderCardDetail = {
  id: 4,
  characterId: 1,
  rarityType: "rarity_4",
  attr: "cute",
  assetbundleName: "res001_no004",
  skillId: 10,
  supportUnit: "none",
  params: paramsAt(60, [10736, 9374, 10435]),
  trainingBonus: 400,
  episodeBonuses: [250, 600],
  scoreUp: [80, 85, 90, 100]
};
const card3: TeamBuilderCardDetail = {
  id: 3,
  characterId: 1,
  rarityType: "rarity_3",
  attr: "mysterious",
  assetbundleName: "res001_no003",
  skillId: 6,
  supportUnit: "none",
  params: paramsAt(50, [8531, 9107, 9637]),
  trainingBonus: 300,
  episodeBonuses: [200, 500],
  scoreUp: [40, 45, 50, 60]
};
const card295: TeamBuilderCardDetail = {
  id: 295,
  characterId: 6,
  rarityType: "rarity_birthday",
  attr: "cute",
  assetbundleName: "res006_no012",
  skillId: 14,
  supportUnit: "none",
  params: paramsAt(60, [11238, 10249, 9166]),
  trainingBonus: 0,
  episodeBonuses: [240, 550],
  scoreUp: [60, 65, 70, 80]
};
const card2: TeamBuilderCardDetail = {
  id: 2,
  characterId: 1,
  rarityType: "rarity_2",
  attr: "happy",
  assetbundleName: "res001_no002",
  skillId: 2,
  supportUnit: "none",
  params: paramsAt(20, [4442, 5049, 3970]),
  trainingBonus: 0,
  episodeBonuses: [150, 300],
  scoreUp: [30, 35, 40, 50]
};

const details = new Map([card4, card3, card295, card2].map((card) => [card.id, card]));
const lookup = (id: number) => details.get(id);

const state = (cardId: number, patch: Partial<TeamCardState>): TeamCardState => ({
  cardId,
  level: 1,
  masterRank: 0,
  skillLevel: 1,
  story1Unlock: false,
  story2Unlock: false,
  trainable: false,
  trained: false,
  ...patch
});

// Card 4, Lv.60, master rank 2, both side stories, trained, skill level 4.
const s4 = state(4, {
  level: 60,
  masterRank: 2,
  skillLevel: 4,
  story1Unlock: true,
  story2Unlock: true,
  trainable: true,
  trained: true
});
// Card 3, Lv.50, side story 1 only, trained.
const s3 = state(3, { level: 50, story1Unlock: true, trainable: true, trained: true });
// Card 295 (birthday), Lv.60, master rank 5, both side stories.
const s295 = state(295, { level: 60, masterRank: 5, story1Unlock: true, story2Unlock: true });
// Card 2, Lv.20, nothing read.
const s2 = state(2, { level: 20 });

describe("team power (classic getPureTeamPowers)", () => {
  it("adds training, side story and master rank rewards to each parameter", () => {
    // Each parameter + 400 (trained) + 250 + 600 (stories) + 200 * 2 (rarity 4 rank 2) = +1650.
    expect(cardPowers(s4, card4)).toEqual([12386, 11024, 12085]);
    // + 300 (trained) + 200 (story 1) = +500 each.
    expect(cardPowers(s3, card3)).toEqual([9031, 9607, 10137]);
    // Birthday cards: the master rank reward table gives rarity 0 nothing, so +790 each.
    expect(cardPowers(s295, card295)).toEqual([12028, 11039, 9956]);
    expect(cardPowers(s2, card2)).toEqual([4442, 5049, 3970]);
  });

  it("sums the team", () => {
    // 35495 + 28775 + 33023 + 13461
    expect(getPureTeamPower([s4, s3, s295, s2], lookup)).toBe(110754);
    expect(getPureTeamPower([s4], lookup)).toBe(35495);
  });

  it("reads nothing for a level without parameters and -1 for an unknown card", () => {
    expect(cardParamsAtLevel(card2, 21)).toEqual([]);
    expect(getPureTeamPower([state(2, { level: 99 })], lookup)).toBe(0);
    expect(getPureTeamPower([state(999, { level: 1 })], lookup)).toBe(-1);
  });
});

describe("profile bonuses", () => {
  it("character rank bonus floors each parameter times its rate", () => {
    const ranks = [
      {
        characterId: 1,
        characterRank: 10,
        power1BonusRate: 1.5,
        power2BonusRate: 1.5,
        power3BonusRate: 1.5
      }
    ];
    // floor(0.015 * 12386) + floor(0.015 * 11024) + floor(0.015 * 12085) = 185 + 165 + 181
    expect(
      getCharacterRankBonus([s4], lookup, [{ characterId: 1, characterRank: 10 }], ranks)
    ).toBe(531);
  });

  it("area item bonus applies character and attribute items", () => {
    const levels = [
      {
        areaItemId: 1,
        level: 1,
        targetUnit: "any",
        targetCardAttr: "any",
        targetGameCharacterId: 1,
        power1BonusRate: 1,
        power1AllMatchBonusRate: 1
      },
      {
        areaItemId: 2,
        level: 1,
        targetUnit: "any",
        targetCardAttr: "cute",
        power1BonusRate: 2,
        power1AllMatchBonusRate: 4
      }
    ];
    const items = [
      { areaItemId: 1, level: 1 },
      { areaItemId: 2, level: 1 }
    ];
    // One cute card: all attributes match, so 1% + 4% = 5% of each parameter, floored:
    // 619 + 551 + 604.
    expect(getAreaItemBonus([s4], lookup, { 1: "light_sound" }, items, levels)).toBe(1774);
  });

  it("title bonus sums the levels' bonuses", () => {
    const honors = [
      {
        id: 1,
        levels: [
          { level: 1, bonus: 50 },
          { level: 2, bonus: 100 }
        ]
      }
    ];
    expect(getHonorBonus([{ honorId: 1, level: 2 }], honors)).toBe(100);
    expect(getHonorBonus([{ honorId: 2, level: 1 }], honors)).toBe(-1);
  });
});

describe("skills", () => {
  it("reads the score-up value at the skill level, clamped", () => {
    expect(getCardSkillRate(s4, card4)).toBe(100);
    expect(getCardSkillRate(state(4, { skillLevel: 9 }), card4)).toBe(100);
    expect(getCardSkillRate(state(4, { skillLevel: 0 }), card4)).toBe(80);
    expect(getTeamSkillRates([s4, s3, s2], lookup)).toEqual([100, 40, 30]);
  });

  it("fills the six solo slots with the leader last", () => {
    expect(soloSkillSlots([100, 40, 30])).toEqual([100, 40, 30, 0, 0, 100]);
  });
});

describe("event bonus (classic eventCardBonus)", () => {
  const event = (
    eventId: number,
    deckBonuses: TeamBuilderEventData["deckBonuses"],
    cardBonuses: Record<number, number> = {}
  ) => ({ eventId, deckBonuses, cardBonuses });

  it("takes the first matching deck bonus and the master rank bonus", () => {
    const data = event(150, [
      {
        bonusRate: 25,
        gameCharacterUnitId: null,
        cardAttr: "cool",
        gameCharacterId: null,
        unit: null
      },
      {
        bonusRate: 50,
        gameCharacterUnitId: 1,
        cardAttr: "cool",
        gameCharacterId: 1,
        unit: "light_sound"
      },
      {
        bonusRate: 25,
        gameCharacterUnitId: 1,
        cardAttr: null,
        gameCharacterId: 1,
        unit: "light_sound"
      }
    ]);
    // Cute card of character 1: only the character bonus matches (25), rarity 4 rank 2 is 15.
    expect(getCardEventBonus(card4, 2, data)).toBe(40);
    // Mysterious card: 25, rarity 3 rank 0 is 0.
    expect(getCardEventBonus(card3, 0, data)).toBe(25);
    expect(getEventBonusRate([s4, s3], lookup, data)).toBe(65);
  });

  it("adds the event card bonus and checks a Virtual Singer's support unit", () => {
    const miku = { ...card4, id: 88, characterId: 21, supportUnit: "idol" };
    const data = event(
      150,
      [
        {
          bonusRate: 25,
          gameCharacterUnitId: 30,
          cardAttr: null,
          gameCharacterId: 21,
          unit: "idol"
        }
      ],
      { 88: 20 }
    );
    // 20 (card) + 25 (deck, support unit idol) + 10 (rarity 4 rank 0); no plain singer bonus.
    expect(getCardEventBonus(miku, 0, data)).toBe(55);
    expect(getCardEventBonus({ ...miku, supportUnit: "street" }, 0, data)).toBe(30);
  });

  it("gives a plain Virtual Singer 15%, and 10% more from event 135", () => {
    const miku = { ...card3, id: 99, characterId: 21, supportUnit: "none" };
    const bonuses = [
      {
        bonusRate: 25,
        gameCharacterUnitId: 31,
        cardAttr: null,
        gameCharacterId: 21,
        unit: "street"
      },
      {
        bonusRate: 25,
        gameCharacterUnitId: 21,
        cardAttr: null,
        gameCharacterId: 21,
        unit: "piapro"
      }
    ];
    // Deck: the street row fails (no support unit), the piapro row matches: 25. Singer: +15.
    // Event 100 uses the table up to 107: rarity 3 rank 5 is 5.
    expect(getCardEventBonus(miku, 5, event(100, bonuses))).toBe(45);
    // Event 140: +10, and the latest table (rarity 3 rank 5 is still 5).
    expect(getCardEventBonus(miku, 5, event(140, bonuses))).toBe(55);
  });

  it("uses the master rank table of the event's era", () => {
    const none = event(40, []);
    expect(getCardEventBonus(card295, 5, none)).toBe(7.5);
    expect(getCardEventBonus(card295, 5, event(30, []))).toBe(0);
    expect(getCardEventBonus(card295, 3, event(200, []))).toBe(11);
    expect(getEventBonusRate([state(2, { masterRank: 3 })], lookup, event(200, []))).toBe(0.6);
  });
});

describe("card states", () => {
  it("starts new cards as classic does", () => {
    expect(defaultCardState(card4)).toEqual({
      cardId: 4,
      level: 60,
      masterRank: 0,
      skillLevel: 1,
      story1Unlock: true,
      story2Unlock: true,
      trainable: true,
      trained: true
    });
    expect(defaultCardState(card295)).toMatchObject({
      level: 50,
      trainable: false,
      trained: false
    });
    expect(defaultCardState(card2)).toMatchObject({ level: 30, trainable: false });
  });

  it("shows trained art past the normal maximum level", () => {
    expect(showsTrainedArt(card4, false, 51)).toBe(true);
    expect(showsTrainedArt(card4, false, 50)).toBe(false);
    expect(showsTrainedArt(card295, true, 60)).toBe(false);
  });

  it("migrates entries saved without side story or trainable fields", () => {
    const find = (id: number) => details.get(id);
    const old = {
      teamCards: [4, 2],
      teamCardsStates: [
        { cardId: 4, level: 60, masterRank: 3, skillLevel: 2, trained: false },
        { cardId: 2, level: 20, masterRank: 0, skillLevel: 1, trained: false }
      ] as TeamCardState[],
      teamTotalPower: 1
    };
    expect(migrateSavedTeam(old, find).teamCardsStates[0]).toEqual({
      cardId: 4,
      level: 60,
      masterRank: 0,
      skillLevel: 2,
      story1Unlock: false,
      story2Unlock: false,
      trainable: true,
      trained: true
    });
    const withoutTrainable: Partial<TeamCardState> = { ...s4 };
    delete withoutTrainable.trainable;
    const noTrainable = {
      ...old,
      teamCardsStates: [withoutTrainable as TeamCardState]
    };
    expect(migrateSavedTeam(noTrainable, find).teamCardsStates[0].trainable).toBe(true);
  });
});

describe("edge cases", () => {
  const card1: TeamBuilderCardDetail = {
    ...card2,
    id: 1,
    rarityType: "rarity_1",
    params: paramsAt(1, [100, 200, 300]),
    episodeBonuses: [0, 0],
    scoreUp: []
  };
  const withCard1 = (id: number) => (id === 1 ? card1 : details.get(id));

  it("reads every rarity's stars and 0 for others", () => {
    expect(["rarity_1", "rarity_2", "rarity_3", "rarity_4"].map(rarityNumber)).toEqual([
      1, 2, 3, 4
    ]);
    expect(rarityNumber("rarity_birthday")).toBe(0);
    expect(rarityNumber("")).toBe(0);
  });

  it("reads no parameters below level 1 or at a fractional level", () => {
    expect(cardParamsAtLevel(card2, 0)).toEqual([]);
    expect(cardParamsAtLevel(card2, 1.5)).toEqual([]);
    expect(cardParamsAtLevel(card1, 1)).toEqual([100, 200, 300]);
  });

  it("answers -1 for a character rank bonus without the card or the rank row", () => {
    const ranks = [
      {
        characterId: 1,
        characterRank: 10,
        power1BonusRate: 1,
        power2BonusRate: 1,
        power3BonusRate: 1
      }
    ];
    expect(
      getCharacterRankBonus(
        [state(999, {})],
        lookup,
        [{ characterId: 1, characterRank: 10 }],
        ranks
      )
    ).toBe(-1);
    expect(getCharacterRankBonus([s4], lookup, [{ characterId: 1, characterRank: 9 }], ranks)).toBe(
      -1
    );
    expect(getCharacterRankBonus([s4], lookup, [], ranks)).toBe(-1);
  });

  it("counts a card without parameters at its level as no character rank bonus", () => {
    const ranks = [
      {
        characterId: 1,
        characterRank: 1,
        power1BonusRate: 5,
        power2BonusRate: 5,
        power3BonusRate: 5
      }
    ];
    expect(
      getCharacterRankBonus(
        [state(2, { level: 99 })],
        lookup,
        [{ characterId: 1, characterRank: 1 }],
        ranks
      )
    ).toBe(0);
  });

  describe("area items", () => {
    const item = (
      areaItemId: number,
      row: Partial<{
        targetUnit: string;
        targetCardAttr: string;
        targetGameCharacterId: number;
        power1BonusRate: number;
        power1AllMatchBonusRate: number;
      }>
    ) => ({
      areaItemId,
      level: 1,
      targetUnit: "any",
      targetCardAttr: "any",
      power1BonusRate: 0,
      power1AllMatchBonusRate: 0,
      ...row
    });
    // Five level 1 cards of one rarity 1 card: 100 + 200 + 300 = 600 power each.
    const five = (patch: Partial<TeamBuilderCardDetail> = {}) => {
      const card = { ...card1, ...patch };
      return {
        states: Array.from({ length: 5 }, () => state(1, {})),
        find: (id: number) => (id === 1 ? card : undefined)
      };
    };

    it("answers -1 when a card is missing", () => {
      expect(getAreaItemBonus([state(999, {})], lookup, {}, [], [])).toBe(-1);
    });

    it("uses the plain attribute rate when the attributes differ", () => {
      const levels = [
        item(1, { targetCardAttr: "cute", power1BonusRate: 10, power1AllMatchBonusRate: 50 })
      ];
      // Card 4 is cute (10% of its powers), card 1 is happy (no attribute item).
      const bonus = getAreaItemBonus(
        [s4, state(1, {})],
        withCard1,
        {},
        [{ areaItemId: 1, level: 1 }],
        levels
      );
      // floor(12386 * 0.1) + floor(11024 * 0.1) + floor(12085 * 0.1)
      expect(bonus).toBe(1238 + 1102 + 1208);
    });

    it("uses the all-match unit rate for five cards of one unit", () => {
      const { states, find } = five();
      const levels = [
        item(1, { targetUnit: "street", power1BonusRate: 10, power1AllMatchBonusRate: 20 })
      ];
      // 20% of 100, 200 and 300 for each of the five cards.
      expect(
        getAreaItemBonus(states, find, { 1: "street" }, [{ areaItemId: 1, level: 1 }], levels)
      ).toBe(5 * (20 + 40 + 60));
      // Four cards are not a full team: the plain 10%.
      expect(
        getAreaItemBonus(
          states.slice(0, 4),
          find,
          { 1: "street" },
          [{ areaItemId: 1, level: 1 }],
          levels
        )
      ).toBe(4 * (10 + 20 + 30));
    });

    it("counts a character without a unit as unit none", () => {
      const { states, find } = five();
      const levels = [
        item(1, { targetUnit: "none", power1BonusRate: 10, power1AllMatchBonusRate: 10 })
      ];
      expect(getAreaItemBonus(states, find, {}, [{ areaItemId: 1, level: 1 }], levels)).toBe(
        5 * (10 + 20 + 30)
      );
    });

    it("gives a Virtual Singer the item of its support unit or the piapro item, the larger", () => {
      const { states, find } = five({ characterId: 21, supportUnit: "idol" });
      const items = [
        { areaItemId: 1, level: 1 },
        { areaItemId: 2, level: 1 }
      ];
      const levels = [
        item(1, { targetUnit: "idol", power1BonusRate: 5, power1AllMatchBonusRate: 10 }),
        item(2, { targetUnit: "piapro", power1BonusRate: 15, power1AllMatchBonusRate: 30 })
      ];
      // All five are piapro characters: the piapro all-match 30% beats the idol 10%.
      expect(getAreaItemBonus(states, find, { 21: "piapro" }, items, levels)).toBe(
        5 * (30 + 60 + 90)
      );
    });

    it("ignores the piapro item for a card without a support unit", () => {
      const { states, find } = five({ characterId: 1, supportUnit: "none" });
      const levels = [
        item(2, { targetUnit: "piapro", power1BonusRate: 15, power1AllMatchBonusRate: 30 })
      ];
      expect(
        getAreaItemBonus(states, find, { 1: "light_sound" }, [{ areaItemId: 2, level: 1 }], levels)
      ).toBe(0);
    });

    it("skips items whose level has no row and powers missing at the card's level", () => {
      const levels = [
        item(1, { targetCardAttr: "happy", power1BonusRate: 50, power1AllMatchBonusRate: 50 })
      ];
      expect(
        getAreaItemBonus(
          [state(1, { level: 7 })],
          withCard1,
          {},
          [{ areaItemId: 1, level: 1 }],
          levels
        )
      ).toBe(0);
      expect(
        getAreaItemBonus([state(1, {})], withCard1, {}, [{ areaItemId: 1, level: 2 }], levels)
      ).toBe(0);
    });
  });

  it("answers no skill without score-up values or a readable level", () => {
    expect(getCardSkillRate(state(1, {}), card1)).toBe(0);
    expect(getCardSkillRate(state(4, { skillLevel: Number.NaN }), card4)).toBe(0);
    expect(getTeamSkillRates([s4, state(999, {})], lookup)).toEqual([100, 0]);
  });

  it("fills the solo slots of an empty team with 0", () => {
    expect(soloSkillSlots([])).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("matches no deck bonus that names neither a character nor an attribute", () => {
    const data = {
      eventId: 30,
      deckBonuses: [
        {
          bonusRate: 50,
          gameCharacterUnitId: null,
          cardAttr: null,
          gameCharacterId: null,
          unit: null
        }
      ],
      cardBonuses: {}
    };
    expect(getCardEventBonus(card4, 0, data)).toBe(0);
  });

  it("takes the singer's lowest unit id first, with a missing id as 0", () => {
    const miku = { ...card3, id: 99, characterId: 21, supportUnit: "street" };
    const deckBonuses = [
      {
        bonusRate: 25,
        gameCharacterUnitId: 31,
        cardAttr: null,
        gameCharacterId: 21,
        unit: "street"
      },
      {
        bonusRate: 25,
        gameCharacterUnitId: null,
        cardAttr: null,
        gameCharacterId: 21,
        unit: "piapro"
      }
    ];
    // Deck bonus (street matches the support unit) 25, then the piapro row sorts first: +15.
    expect(getCardEventBonus(miku, 0, { eventId: 100, deckBonuses, cardBonuses: {} })).toBe(40);
    expect(
      getCardEventBonus(miku, 0, {
        eventId: 100,
        deckBonuses: [...deckBonuses].reverse(),
        cardBonuses: {}
      })
    ).toBe(40);
  });

  it("adds no master rank bonus for an unknown rarity or rank", () => {
    const odd = { ...card4, rarityType: "rarity_9" };
    expect(getCardEventBonus(odd, 3, { eventId: 200, deckBonuses: [], cardBonuses: {} })).toBe(0);
    expect(
      getCardEventBonus(card4, Number.NaN, { eventId: 200, deckBonuses: [], cardBonuses: {} })
    ).toBe(10);
  });

  it("leaves a missing card out of the team's event bonus", () => {
    expect(
      getEventBonusRate([s4, state(999, {})], lookup, {
        eventId: 200,
        deckBonuses: [],
        cardBonuses: {}
      })
    ).toBe(15);
  });

  describe("saved team migration", () => {
    const entry = (states: TeamCardState[]) => ({
      teamCards: states.map((item) => item.cardId),
      teamCardsStates: states,
      teamTotalPower: 1
    });
    const find = (id: number) => details.get(id);

    it("keeps an empty team and a current entry as they are", () => {
      const empty = entry([]);
      expect(migrateSavedTeam(empty, find)).toBe(empty);
      const current = entry([s4]);
      expect(migrateSavedTeam(current, find)).toBe(current);
    });

    it("migrates an unknown or birthday card as untrained", () => {
      const old = entry([
        { cardId: 999, level: 60, masterRank: 1, skillLevel: 1 } as TeamCardState,
        { cardId: 295, level: 60, masterRank: 1, skillLevel: 1 } as TeamCardState
      ]);
      expect(
        migrateSavedTeam(old, find).teamCardsStates.map(({ trainable, trained }) => ({
          trainable,
          trained
        }))
      ).toEqual([
        { trainable: false, trained: false },
        { trainable: false, trained: false }
      ]);
    });

    it("marks an unknown card not trainable when adding the trainable field", () => {
      const withoutTrainable: Partial<TeamCardState> = { ...state(999, {}) };
      delete withoutTrainable.trainable;
      const migrated = migrateSavedTeam(entry([withoutTrainable as TeamCardState]), find);
      expect(migrated.teamCardsStates[0].trainable).toBe(false);
    });
  });
});
