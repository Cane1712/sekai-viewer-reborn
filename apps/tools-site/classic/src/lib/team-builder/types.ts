export type TeamCardState = {
  cardId: number;
  level: number;
  masterRank: number;
  skillLevel: number;
  story1Unlock: boolean;
  story2Unlock: boolean;
  /** Not a birthday card, three stars or more. */
  trainable: boolean;
  trained: boolean;
};

/** The first card is the leader. Fields match the original viewer's saved entries. */
export type SavedTeam = {
  name?: string;
  teamCards: number[];
  teamCardsStates: TeamCardState[];
  teamTotalPower: number;
};

export type TeamBuilderIndexCard = {
  id: number;
  characterId: number;
  /** `rarity_1` .. `rarity_4` or `rarity_birthday`. */
  rarityType: string;
  attr: string;
  assetbundleName: string;
  skillId: number;
  supportUnit: string;
};

export type TeamBuilderIndexCharacter = {
  id: number;
  /** Family name first, as the game writes it in the region's own table. */
  name: string;
  /** Given name first, from the English name fields; null when the table has none. */
  nameEnglish: string | null;
};

export type TeamBuilderIndexSkill = {
  id: number;
  descriptionSpriteName: string;
  /** The first effect fires on PERFECT only. */
  perfect: boolean;
  /** The first effect is `score_up_condition_life`. */
  life: boolean;
};

export type TeamBuilderIndex = {
  status: "available" | "unavailable";
  characters: TeamBuilderIndexCharacter[];
  skills: TeamBuilderIndexSkill[];
  cards: TeamBuilderIndexCard[];
};

export type TeamBuilderCardDetail = TeamBuilderIndexCard & {
  /** `params[n][level - 1]` is parameter n+1 at that level. */
  params: [number[], number[], number[]];
  /** Added to each of the three parameters. */
  trainingBonus: number;
  /** Side story 1 and 2, each added to every parameter when read. */
  episodeBonuses: [number, number];
  /** Percent per skill level. */
  scoreUp: number[];
};

export type TeamBuilderDeckBonus = {
  bonusRate: number;
  gameCharacterUnitId: number | null;
  cardAttr: string | null;
  gameCharacterId: number | null;
  unit: string | null;
};

export type TeamBuilderEventData = {
  status: "available" | "unavailable";
  eventId: number;
  deckBonuses: TeamBuilderDeckBonus[];
  /** Card id to bonus rate. */
  cardBonuses: Record<number, number>;
};
