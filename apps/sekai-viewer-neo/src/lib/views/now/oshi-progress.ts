// Now › Your oshi: how far the visitor is with one character's cards (owned, 4★ owned, the 4★
// still missing) and their card side stories not read yet. Pure helpers.
import type { ReadingProgress } from "#lib/local/local-data.js";
import type { MeCard } from "../me/me-data.js";

export type OshiProgress = {
  /** The character's released cards, and how many the visitor owns. */
  readonly released: number;
  readonly owned: number;
  readonly four: number;
  readonly fourOwned: number;
  /** 4★ cards not owned yet, newest first. */
  readonly missingFour: readonly MeCard[];
  /** Card side stories (two a card) not marked read. */
  readonly unread: number;
};

const SIDE_STORIES = [1, 2] as const;

export const oshiProgress = (
  cards: readonly MeCard[],
  characterId: number,
  owned: readonly number[],
  reading: Readonly<Record<string, ReadingProgress>>,
  now: number
): OshiProgress => {
  const have = new Set(owned);
  const released = cards
    .filter(
      (card) =>
        card.characterId === characterId && (card.releaseAt === null || card.releaseAt <= now)
    )
    .sort((left, right) => (right.releaseAt ?? 0) - (left.releaseAt ?? 0) || right.id - left.id);
  const four = released.filter((card) => card.rarity === "rarity_4");
  return {
    released: released.length,
    owned: released.filter((card) => have.has(card.id)).length,
    four: four.length,
    fourOwned: four.filter((card) => have.has(card.id)).length,
    missingFour: four.filter((card) => !have.has(card.id)),
    unread: released.reduce(
      (sum, card) =>
        sum +
        SIDE_STORIES.filter((part) => reading[`card/${card.id}/${part}`]?.read !== true).length,
      0
    )
  };
};
