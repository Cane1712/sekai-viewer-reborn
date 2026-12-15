// The event bonus a card gives (Boost Cards): the event card bonus, the matching deck
// bonus, the virtual singer bonus and the master rank range of the card's rarity.

export type BoostDeckBonus = {
  gameCharacterUnitId: number | null;
  cardAttr: string | null;
  bonusRate: number;
};

export type BoostCharacterUnit = { id: number; gameCharacterId: number; unit: string };

export type BoostCardInput = {
  id: number;
  characterId: number;
  attr: string | null;
  rarityType: string | null;
  supportUnit: string | null;
  releaseAt: number | null;
};

export type BoostResult = { minBonus: number; maxBonus: number };

// Master rank bonus per rarity (ranks 0 to 5), by the last event id each table applied to.
const MASTER_RANK_BONUS: readonly [number, Record<string, readonly number[]>][] = [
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

export const eventCardBonus = (
  eventId: number,
  card: BoostCardInput,
  deckBonuses: readonly BoostDeckBonus[],
  characterUnits: ReadonlyMap<number, BoostCharacterUnit>,
  eventCardBonusRate: number | null
): BoostResult => {
  let base = eventCardBonusRate ?? 0;

  const deckBonus = deckBonuses.find((bonus) => {
    if (bonus.cardAttr && !bonus.gameCharacterUnitId) return bonus.cardAttr === card.attr;
    const unit = bonus.gameCharacterUnitId ? characterUnits.get(bonus.gameCharacterUnitId) : null;
    if (!unit || unit.gameCharacterId !== card.characterId) return false;
    const attrMatch = !bonus.cardAttr || bonus.cardAttr === card.attr;
    return card.characterId < 21
      ? attrMatch
      : attrMatch && (unit.unit === "piapro" || card.supportUnit === unit.unit);
  });
  base += deckBonus?.bonusRate ?? 0;

  if (card.characterId >= 21) {
    const bonusUnitIds = new Set(
      deckBonuses.flatMap((bonus) => (bonus.gameCharacterUnitId ? [bonus.gameCharacterUnitId] : []))
    );
    const singerUnit = [...characterUnits.values()].find(
      (unit) => bonusUnitIds.has(unit.id) && unit.gameCharacterId === card.characterId
    );
    if (singerUnit && (singerUnit.unit === "piapro" || card.supportUnit === "none")) {
      base += 15;
      if (eventId >= 135) base += 10;
    }
  }

  const table = MASTER_RANK_BONUS.find(([maxEventId]) => eventId <= maxEventId)?.[1];
  const ranks = (card.rarityType && table?.[card.rarityType]) || [0, 0, 0, 0, 0, 0];
  return { minBonus: base + ranks[0], maxBonus: base + ranks[5] };
};

export type BoostCard<Card extends BoostCardInput> = BoostResult & { card: Card };

/** The Boost Cards list: cards out by the event's end with at least +25%, best first. */
export const listBoostCards = <Card extends BoostCardInput>(args: {
  eventId: number;
  aggregateAt: number;
  cards: Iterable<Card>;
  deckBonuses: readonly BoostDeckBonus[];
  characterUnits: ReadonlyMap<number, BoostCharacterUnit>;
  eventCardRates: ReadonlyMap<number, number>;
}): BoostCard<Card>[] => {
  const result: BoostCard<Card>[] = [];
  for (const card of args.cards) {
    if ((card.releaseAt ?? 0) > args.aggregateAt) continue;
    const bonus = eventCardBonus(
      args.eventId,
      card,
      args.deckBonuses,
      args.characterUnits,
      args.eventCardRates.get(card.id) ?? null
    );
    if (bonus.minBonus >= 25) result.push({ ...bonus, card });
  }
  return result.sort(
    (a, b) =>
      b.minBonus - a.minBonus ||
      b.maxBonus - a.maxBonus ||
      (b.card.rarityType ?? "").localeCompare(a.card.rarityType ?? "")
  );
};
