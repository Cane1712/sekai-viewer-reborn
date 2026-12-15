import type {
  SavedTeam,
  TeamBuilderCardDetail,
  TeamBuilderEventData,
  TeamBuilderIndexCard,
  TeamCardState
} from "./types.js";

export const TEAM_SIZE = 5;

/** Stars, with birthday cards as 0. */
export const rarityNumber = (rarityType: string): number => {
  switch (rarityType) {
    case "rarity_1":
      return 1;
    case "rarity_2":
      return 2;
    case "rarity_3":
      return 3;
    case "rarity_4":
      return 4;
    default:
      return 0;
  }
};

/** Level a newly added card starts at, by `rarityNumber`. */
export const NEW_CARD_LEVEL = [50, 20, 30, 50, 60] as const;
/** Highest level before training, by `rarityNumber`. */
export const MAX_NORMAL_LEVEL = [0, 20, 30, 40, 50] as const;
/** Power each master rank adds to every parameter, by `rarityNumber`. */
export const MASTER_RANK_REWARDS = [0, 50, 100, 150, 200] as const;
/** Event bonus of a Virtual Singer card without a support unit (or of a piapro bonus unit). */
export const PURE_VIRTUAL_SINGER_BONUS = 15;

type CardLike = Pick<TeamBuilderIndexCard, "rarityType">;

export const isBirthdayCard = (card: CardLike): boolean => card.rarityType === "rarity_birthday";

export const isTrainable = (card: CardLike): boolean =>
  !isBirthdayCard(card) && rarityNumber(card.rarityType) >= 3;

/** Trained, or levelled past the normal maximum. */
export const showsTrainedArt = (
  card: CardLike,
  trained: boolean,
  level?: number | null
): boolean => {
  const rarity = rarityNumber(card.rarityType);
  return (
    rarity >= 3 &&
    !isBirthdayCard(card) &&
    (trained || (typeof level === "number" && level > MAX_NORMAL_LEVEL[rarity]))
  );
};

export const defaultCardState = (card: TeamBuilderIndexCard): TeamCardState => {
  const trainable = isTrainable(card);
  return {
    cardId: card.id,
    level: NEW_CARD_LEVEL[rarityNumber(card.rarityType)],
    masterRank: 0,
    skillLevel: 1,
    story1Unlock: true,
    story2Unlock: true,
    trainable,
    trained: trainable
  };
};

/** Empty when the card has no row for `level`. */
export const cardParamsAtLevel = (detail: TeamBuilderCardDetail, level: number): number[] => {
  if (!Number.isInteger(level) || level < 1) return [];
  const values = detail.params.map((param) => param[level - 1]);
  return values.every((value) => typeof value === "number") ? values : [];
};

/** Training, side story and master rank rewards are each added to all three parameters. */
export const cardPowers = (state: TeamCardState, detail: TeamBuilderCardDetail): number[] => {
  const training = state.trained ? detail.trainingBonus : 0;
  const episodes =
    Number(state.story1Unlock) * detail.episodeBonuses[0] +
    Number(state.story2Unlock) * detail.episodeBonuses[1];
  const masterRank = MASTER_RANK_REWARDS[rarityNumber(detail.rarityType)] * state.masterRank;
  return cardParamsAtLevel(detail, state.level).map(
    (power) => power + training + episodes + masterRank
  );
};

export type CardDetailLookup = (cardId: number) => TeamBuilderCardDetail | undefined;

const lookupAll = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup
): TeamBuilderCardDetail[] | null => {
  const details = states.map((state) => lookup(state.cardId));
  return details.every((detail): detail is TeamBuilderCardDetail => detail !== undefined)
    ? details
    : null;
};

/** The team's power from the cards alone; -1 when a card's data is missing. */
export const getPureTeamPower = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup
): number => {
  const details = lookupAll(states, lookup);
  if (details === null) return -1;
  return states.reduce(
    (sum, state, index) =>
      sum + cardPowers(state, details[index]).reduce((total, power) => total + power, 0),
    0
  );
};

export type UserCharacterRank = { characterId: number; characterRank: number };
/** A `characterRanks` master row. */
export type CharacterRankRow = {
  characterId: number;
  characterRank: number;
  power1BonusRate: number;
  power2BonusRate: number;
  power3BonusRate: number;
};

/** Each parameter times its rank bonus rate, floored; -1 when data is missing. */
export const getCharacterRankBonus = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup,
  userCharacters: readonly UserCharacterRank[],
  characterRanks: readonly CharacterRankRow[]
): number => {
  const details = lookupAll(states, lookup);
  if (details === null) return -1;
  let sum = 0;
  for (const [index, state] of states.entries()) {
    const detail = details[index];
    const chara = userCharacters.find((item) => item.characterId === detail.characterId);
    const rank = characterRanks.find(
      (row) => row.characterId === chara?.characterId && row.characterRank === chara?.characterRank
    );
    if (!rank) return -1;
    const powers = cardPowers(state, detail);
    const rates = [rank.power1BonusRate, rank.power2BonusRate, rank.power3BonusRate];
    rates.forEach((rate, param) => {
      sum += Math.floor((Math.round(rate * 100) / 10000) * (powers[param] ?? 0));
    });
  }
  return sum;
};

export type UserAreaItem = { areaItemId: number; level: number };
/** An `areaItemLevels` master row. */
export type AreaItemLevelRow = {
  areaItemId: number;
  level: number;
  targetUnit: string;
  targetCardAttr: string;
  targetGameCharacterId?: number;
  power1BonusRate: number;
  power1AllMatchBonusRate: number;
};

const sumRates = (
  rows: readonly AreaItemLevelRow[],
  key: "power1BonusRate" | "power1AllMatchBonusRate"
): number => Number(rows.reduce((sum, row) => sum + row[key], 0).toPrecision(3));

/**
 * All-match rates apply to a one-attribute or one-unit team. For a profile backend that does
 * not send a precomputed area item bonus.
 */
export const getAreaItemBonus = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup,
  characterUnits: Readonly<Record<number, string>>,
  userAreaItems: readonly UserAreaItem[],
  areaItemLevels: readonly AreaItemLevelRow[]
): number => {
  const details = lookupAll(states, lookup);
  if (details === null) return -1;
  const cards = details.map((detail) => ({
    ...detail,
    unit: characterUnits[detail.characterId] ?? "none"
  }));
  const powers = states.map((state, index) => cardPowers(state, details[index]));
  const itemLevels = userAreaItems
    .map((item) =>
      areaItemLevels.find((row) => row.areaItemId === item.areaItemId && row.level === item.level)
    )
    .filter((row): row is AreaItemLevelRow => row !== undefined);

  const charaRates = cards.map((card) =>
    sumRates(
      itemLevels.filter((row) => row.targetGameCharacterId === card.characterId),
      "power1BonusRate"
    )
  );

  const attrsAllSame = new Set(cards.map((card) => card.attr)).size === 1;
  const attrRates = cards.map((card) =>
    sumRates(
      itemLevels.filter((row) => row.targetCardAttr === card.attr),
      attrsAllSame ? "power1AllMatchBonusRate" : "power1BonusRate"
    )
  );

  const supportUnits = cards.map((card) => (card.unit === "piapro" ? card.supportUnit : card.unit));
  const unitsAllSame = cards.length === TEAM_SIZE && new Set(supportUnits).size === 1;
  const unitRates = supportUnits.map((unit) =>
    sumRates(
      itemLevels.filter((row) => row.targetUnit === unit),
      unitsAllSame ? "power1AllMatchBonusRate" : "power1BonusRate"
    )
  );

  const allPiapro = cards.filter((card) => card.unit === "piapro").length === TEAM_SIZE;
  const piaproRate = sumRates(
    itemLevels.filter((row) => row.targetUnit === "piapro"),
    allPiapro ? "power1AllMatchBonusRate" : "power1BonusRate"
  );
  cards.forEach((card, index) => {
    if (card.supportUnit !== "none") unitRates[index] = Math.max(unitRates[index], piaproRate);
  });

  return cards.reduce((sum, _card, index) => {
    const rate = charaRates[index] + attrRates[index] + unitRates[index];
    return (
      sum +
      [0, 1, 2].reduce(
        (total, param) => total + Math.floor(((powers[index][param] ?? 0) * rate) / 100),
        0
      )
    );
  }, 0);
};

export type UserHonorLevel = { honorId: number; level: number };
export type HonorRow = { id: number; levels: { level: number; bonus: number }[] };

/** -1 when data is missing. */
export const getHonorBonus = (
  userHonors: readonly UserHonorLevel[],
  honors: readonly HonorRow[]
): number => {
  let sum = 0;
  for (const userHonor of userHonors) {
    const bonus = honors
      .find((honor) => honor.id === userHonor.honorId)
      ?.levels.find((level) => level.level === userHonor.level)?.bonus;
    if (bonus === undefined) return -1;
    sum += bonus;
  }
  return sum;
};

/** Score-up in percent; the level is clamped to the levels the skill has. */
export const getCardSkillRate = (state: TeamCardState, detail: TeamBuilderCardDetail): number => {
  if (detail.scoreUp.length === 0) return 0;
  const level = Math.trunc(Number(state.skillLevel));
  if (!Number.isFinite(level)) return 0;
  const clamped = Math.max(1, Math.min(level, detail.scoreUp.length));
  return detail.scoreUp[clamped - 1];
};

/** Every member's skill in percent, leader first; 0 for a card whose data is missing. */
export const getTeamSkillRates = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup
): number[] =>
  states.map((state) => {
    const detail = lookup(state.cardId);
    return detail ? getCardSkillRate(state, detail) : 0;
  });

/** The five members (0 for an empty place), then the leader again in the sixth slot. */
export const soloSkillSlots = (skillRates: readonly number[]): number[] => {
  const slots = Array.from({ length: TEAM_SIZE }, (_, index) => skillRates[index] ?? 0);
  slots.push(skillRates[0] ?? 0);
  return slots;
};

/** By rarity and master rank (0 to 5), keyed by the last event id each table applies to. */
export const MASTER_RANK_EVENT_BONUS: readonly (readonly [number, Record<string, number[]>])[] = [
  [
    35,
    {
      rarity_1: [0, 0, 0, 0, 0, 0],
      rarity_2: [0, 0, 0, 0, 0, 0],
      rarity_3: [0, 0, 0, 0, 0, 0],
      rarity_4: [0, 0, 0, 0, 0, 0],
      rarity_birthday: [0, 0, 0, 0, 0, 0]
    }
  ],
  [
    53,
    {
      rarity_1: [0, 0.1, 0.2, 0.3, 0.4, 0.5],
      rarity_2: [0, 0.2, 0.4, 0.6, 0.8, 1],
      rarity_3: [0, 1, 2, 3, 4, 5],
      rarity_4: [0, 2, 4, 6, 8, 10],
      rarity_birthday: [0, 1.5, 3, 4.5, 6, 7.5]
    }
  ],
  [
    107,
    {
      rarity_1: [0, 0.1, 0.2, 0.3, 0.4, 0.5],
      rarity_2: [0, 0.2, 0.4, 0.6, 0.8, 1],
      rarity_3: [0, 1, 2, 3, 4, 5],
      rarity_4: [0, 10, 11, 12, 13, 15],
      rarity_birthday: [0, 5, 6, 7, 8, 10]
    }
  ],
  [
    Number.POSITIVE_INFINITY,
    {
      rarity_1: [0, 0.1, 0.2, 0.3, 0.4, 0.5],
      rarity_2: [0, 0.2, 0.4, 0.6, 0.8, 1],
      rarity_3: [0, 1, 2, 3, 4, 5],
      rarity_4: [10, 12.5, 15, 17.5, 20, 25],
      rarity_birthday: [5, 7, 9, 11, 13, 15]
    }
  ]
];

/** Event id from which a plain Virtual Singer card gets the extra bonus. */
export const VIRTUAL_SINGER_EXTRA_FROM_EVENT = 135;
export const VIRTUAL_SINGER_EXTRA_BONUS = 10;

type EventBonusCard = Pick<
  TeamBuilderCardDetail,
  "id" | "characterId" | "attr" | "supportUnit" | "rarityType"
>;

/**
 * In percent. Only the first matching deck bonus counts; a Virtual Singer matches one only when
 * its unit is the card's support unit or piapro.
 */
export const getCardEventBonus = (
  card: EventBonusCard,
  masterRank: number,
  event: Pick<TeamBuilderEventData, "eventId" | "deckBonuses" | "cardBonuses">
): number => {
  let bonus = Object.hasOwn(event.cardBonuses, card.id) ? event.cardBonuses[card.id] : 0;
  const deckBonus = event.deckBonuses.find((item) => {
    if (item.cardAttr !== null && item.gameCharacterId === null) return item.cardAttr === card.attr;
    if (item.gameCharacterId === null || item.gameCharacterId !== card.characterId) return false;
    const attrMatch = item.cardAttr === null || item.cardAttr === card.attr;
    return card.characterId < 21
      ? attrMatch
      : attrMatch && (item.unit === "piapro" || card.supportUnit === item.unit);
  });
  bonus += deckBonus ? deckBonus.bonusRate : 0;

  if (card.characterId >= 21) {
    // The character's unit among the bonus units, lowest unit id first as the table is read.
    const singerUnit = event.deckBonuses
      .filter((item) => item.gameCharacterId === card.characterId && item.unit !== null)
      .sort((left, right) => (left.gameCharacterUnitId ?? 0) - (right.gameCharacterUnitId ?? 0))[0];
    if (singerUnit && (singerUnit.unit === "piapro" || card.supportUnit === "none")) {
      bonus += PURE_VIRTUAL_SINGER_BONUS;
      if (event.eventId >= VIRTUAL_SINGER_EXTRA_FROM_EVENT) bonus += VIRTUAL_SINGER_EXTRA_BONUS;
    }
  }

  const table = MASTER_RANK_EVENT_BONUS.find(([lastEventId]) => event.eventId <= lastEventId)![1];
  const rank = Math.max(0, Math.min(5, Math.trunc(masterRank) || 0));
  bonus += table[card.rarityType]?.[rank] ?? 0;
  return bonus;
};

export const getEventBonusRate = (
  states: readonly TeamCardState[],
  lookup: CardDetailLookup,
  event: Pick<TeamBuilderEventData, "eventId" | "deckBonuses" | "cardBonuses">
): number =>
  // Rounded to two decimals: the master rank steps (0.1, 12.5) are not exact in binary.
  Math.round(
    states.reduce((sum, state) => {
      const card = lookup(state.cardId);
      return card ? sum + getCardEventBonus(card, state.masterRank, event) : sum;
    }, 0) * 100
  ) / 100;

/**
 * Upgrades an entry saved by an older version: without side story fields they are set off and
 * the card counts as trained when levelled past the normal maximum.
 */
export const migrateSavedTeam = (
  entry: SavedTeam,
  findCard: (cardId: number) => CardLike | undefined
): SavedTeam => {
  const first = entry.teamCardsStates[0] as Partial<TeamCardState> | undefined;
  if (!first) return entry;
  if (!Object.hasOwn(first, "story1Unlock")) {
    return {
      ...entry,
      teamCardsStates: entry.teamCardsStates.map((state) => {
        const card = findCard(state.cardId);
        const trainable = card ? isTrainable(card) : false;
        return {
          ...state,
          masterRank: 0,
          story1Unlock: false,
          story2Unlock: false,
          trainable,
          trained:
            card !== undefined &&
            !isBirthdayCard(card) &&
            state.level > MAX_NORMAL_LEVEL[rarityNumber(card.rarityType)]
        };
      })
    };
  }
  if (!Object.hasOwn(first, "trainable")) {
    return {
      ...entry,
      teamCardsStates: entry.teamCardsStates.map((state) => {
        const card = findCard(state.cardId);
        return { ...state, trainable: card ? isTrainable(card) : false };
      })
    };
  }
  return entry;
};
