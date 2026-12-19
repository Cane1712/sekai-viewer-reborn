import { unitOfCharacter, type UnitCode } from "@platform/sekai-domain";
import type { ReadingProgress } from "#lib/local/local-data.js";

// Pure shaping for Me (spec II.5) and the bulk-add layer (III.9).

/** A card as Me and the bulk-add layer need it (`CardListItem` of the cards loader). */
export type MeCard = {
  readonly id: number;
  readonly prefix: string;
  readonly assetBundleName: string | null;
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly characterId: number | null;
  readonly releaseAt: number | null;
  readonly skillKind: string | null;
};

/**
 * The asset bucket of card thumbnails here. The JP bucket has every card but the few released
 * only elsewhere; other buckets lack most cards, and the visitor's cards span all of them.
 */
export const thumbRegion = "jp";

/** Cards by ID. */
export const cardsById = <T extends MeCard>(cards: readonly T[]): ReadonlyMap<number, T> =>
  new Map(cards.map((card) => [card.id, card]));

/**
 * The reader's URL of a stored story key ("event/12/3" → `/story/jp/event/12-3`): the first part
 * is the kind, the rest the story's key in the reader's path.
 */
export const storyHref = (region: string, key: string): string => {
  const [kind = "", ...rest] = key.split("/").filter(Boolean);
  return `/story/${region}/${kind}/${rest.join("-")}`;
};

/** The kind and the numbers of a stored story key, for its label. */
export const storyParts = (key: string): { kind: string; parts: string[] } => {
  const [kind = "", ...parts] = key.split("/").filter(Boolean);
  return { kind, parts };
};

export type ContinueReading = {
  readonly key: string;
  readonly progress: ReadingProgress;
  /** 0–100. */
  readonly percent: number;
};

/** The story read most recently and not finished, or null. */
export const continueReading = (
  reading: Readonly<Record<string, ReadingProgress>>
): ContinueReading | null => {
  const latest = Object.entries(reading)
    .filter(([, progress]) => !progress.read && progress.total > 0)
    .sort(([, a], [, b]) => b.at - a.at)[0];
  if (!latest) return null;
  const [key, progress] = latest;
  const percent = Math.min(100, Math.max(0, Math.round((progress.line / progress.total) * 100)));
  return { key, progress, percent };
};

export type BulkCriteria = {
  readonly units: readonly UnitCode[];
  readonly rarities: readonly string[];
  /** Characters left out. */
  readonly excluded: readonly number[];
  /** Leave out cards not released yet (settings › Spoilers). */
  readonly releasedBy: number | null;
};

/** The cards a bulk add would cover: of the chosen units' characters and rarities. */
export const matchCards = <T extends MeCard>(cards: readonly T[], criteria: BulkCriteria): T[] => {
  if (criteria.units.length === 0 || criteria.rarities.length === 0) return [];
  return cards.filter((card) => {
    if (card.characterId === null || criteria.excluded.includes(card.characterId)) return false;
    const unit = unitOfCharacter(card.characterId);
    if (unit === null || !criteria.units.includes(unit)) return false;
    if (!criteria.rarities.includes(card.rarity ?? "")) return false;
    return (
      criteria.releasedBy === null ||
      card.releaseAt === null ||
      card.releaseAt <= criteria.releasedBy
    );
  });
};

/** The character's newest card released by `now`. */
export const latestCardOf = <T extends MeCard>(
  cards: readonly T[],
  characterId: number,
  now: number
): T | null =>
  cards.reduce<T | null>((latest, card) => {
    if (card.characterId !== characterId || card.releaseAt === null || card.releaseAt > now) {
      return latest;
    }
    return latest === null || (latest.releaseAt ?? 0) < card.releaseAt ? card : latest;
  }, null);

/** Owned cards in the order Me shows them: just added first, then the newest cards. */
export const ownedOrder = <T extends MeCard>(
  cards: readonly T[],
  addedAt: Readonly<Record<string, number>>
): T[] =>
  [...cards].sort(
    (a, b) =>
      (addedAt[b.id] ?? 0) - (addedAt[a.id] ?? 0) ||
      (b.releaseAt ?? 0) - (a.releaseAt ?? 0) ||
      b.id - a.id
  );

/** Index of the highest value of a row (null when there is no single highest). */
export const highestIndex = (values: readonly (number | null)[]): number | null => {
  let best: number | null = null;
  let index: number | null = null;
  let tie = false;
  values.forEach((value, i) => {
    if (value === null) return;
    if (best === null || value > best) {
      best = value;
      index = i;
      tie = false;
    } else if (value === best) {
      tie = true;
    }
  });
  return tie || values.filter((value) => value !== null).length < 2 ? null : index;
};

/** Whether a row's values differ ("Only differences"). */
export const differs = (values: readonly (string | number | null)[]): boolean =>
  new Set(values).size > 1;
