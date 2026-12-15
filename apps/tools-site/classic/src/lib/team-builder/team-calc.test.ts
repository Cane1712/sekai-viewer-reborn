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
