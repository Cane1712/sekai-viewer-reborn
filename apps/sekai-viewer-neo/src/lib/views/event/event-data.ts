import {
  cardBonusMatch,
  rarityBonusRate,
  rarityStars,
  type BonusMatch,
  type EventCard,
  type EventDeckBonus,
  type RarityBonus
} from "@platform/sekai-domain";
import type { MeCard } from "../me/me-data.js";

// Shaping for the event layer and the Now page, in the browser: the visitor's owned cards are
// local, so their bonus is worked out here.

/** A card of `/api/me/<region>/cards` (the list item carries the support unit too). */
export type IndexCard = MeCard & { readonly supportUnit?: string | null };

export type OwnedBonusCard = IndexCard & {
  readonly match: BonusMatch;
  /** The card's whole event bonus: its row, its rarity at its master rank and its own event. */
  readonly bonus: number;
};

export type EventBonusTable = {
  readonly deck: readonly EventDeckBonus[];
  readonly rarity: readonly RarityBonus[];
};

/**
 * The owned cards that get the event's bonus: full matches first, then by bonus and rarity.
 * `characterOnly` leaves out cards matched by attribute alone. `details` gives the visitor's
 * master ranks (`LocalData.cardDetails`); a card without one counts at master rank 0.
 */
export const ownedBonusCards = (
  cards: readonly IndexCard[],
  owned: readonly number[],
  table: EventBonusTable,
  eventCards: readonly EventCard[],
  characterOnly = false,
  details: Readonly<Record<string, { readonly masterRank: number }>> = {}
): OwnedBonusCard[] => {
  const ownedSet = new Set(owned);
  const eventBonus = new Map(eventCards.map((card) => [card.cardId, card.bonusRate]));
  const order = { full: 0, character: 1, attr: 2 };
  return cards
    .filter((card) => ownedSet.has(card.id))
    .map((card) => {
      const match = cardBonusMatch(
        { characterId: card.characterId, attr: card.attr, supportUnit: card.supportUnit ?? null },
        table.deck
      );
      if (match === null || (characterOnly && match.kind === "attr")) return null;
      const bonus =
        match.rate +
        rarityBonusRate(table.rarity, card.rarity, details[card.id]?.masterRank ?? 0) +
        (eventBonus.get(card.id) ?? 0);
      return { ...card, match, bonus };
    })
    .filter((card): card is OwnedBonusCard => card !== null)
    .sort(
      (left, right) =>
        order[left.match.kind] - order[right.match.kind] ||
        right.bonus - left.bonus ||
        rarityStars(right.rarity) - rarityStars(left.rarity) ||
        right.id - left.id
    );
};

/**
 * The song pick's team: the five owned cards with the highest bonus, one per character (a deck
 * cannot hold the same character twice).
 */
export const pickTeam = (cards: readonly OwnedBonusCard[]): OwnedBonusCard[] => {
  const team: OwnedBonusCard[] = [];
  const characters = new Set<number | null>();
  const sorted = [...cards].sort(
    (left, right) =>
      right.bonus - left.bonus ||
      rarityStars(right.rarity) - rarityStars(left.rarity) ||
      right.id - left.id
  );
  for (const card of sorted) {
    if (team.length === 5) break;
    // A card without a known character is not held back by another one.
    if (card.characterId !== null && characters.has(card.characterId)) continue;
    characters.add(card.characterId);
    team.push(card);
  }
  return team;
};

/** The key of an event's planner inputs in local data. */
export const plannerKey = (region: string, eventId: number): string => `${region}-${eventId}`;

/** "2.1M", "870k" style short points. */
export const shortPoints = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);
