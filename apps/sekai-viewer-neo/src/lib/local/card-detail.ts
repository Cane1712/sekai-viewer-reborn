// The visitor's copy of an owned card (`LocalData.cardDetails`) and the power it gives: the
// card layer edits it, thumbnails show its level and master rank, and event bonuses count its
// master rank. Pure helpers.
import type { CardEpisode, CardPower } from "@platform/sekai-domain";
import type { CardDetail } from "./local-data.js";

export type CardDetailInput = Omit<CardDetail, "updatedAt">;

/** What a card's detail can be: its top level trained (and untrained), and its skill's top level. */
export type CardDetailRange = {
  /** The highest level (trained, for a card that can be). */
  readonly top: number;
  readonly trainable: boolean;
  readonly skillTop: number;
  /** Side stories the card has: 0–2. */
  readonly stories: number;
};

/** Training raises a card's level cap by 10 (3★ 40 → 50, 4★ 50 → 60). */
export const TRAINING_LEVELS = 10;
export const MAX_MASTER_RANK = 5;

/** A card's side stories in reading order (the first part, then the second). */
export const sideStories = <T extends { readonly part: string | null }>(
  episodes: readonly T[]
): T[] =>
  ["first_part", "second_part"]
    .map((part) => episodes.find((episode) => episode.part === part))
    .filter((episode) => episode !== undefined);

/**
 * A card's range from its data: `powerTop` is the last level of its power table (the cap after
 * training), `maxLevel` the cap before training, used when the table is missing.
 */
export const detailRange = (input: {
  readonly powerTop: number | undefined;
  readonly maxLevel: number | null;
  readonly trainable: boolean;
  readonly skillMaxLevel: number | undefined;
  readonly stories: number;
}): CardDetailRange => ({
  top: input.powerTop ?? (input.maxLevel ?? 1) + (input.trainable ? TRAINING_LEVELS : 0),
  trainable: input.trainable,
  skillTop: input.skillMaxLevel ?? 1,
  stories: input.stories
});

export const levelCap = (range: CardDetailRange, trained: boolean): number =>
  range.trainable && !trained ? Math.max(1, range.top - TRAINING_LEVELS) : range.top;

/** A card without a detail is taken as fully raised, at master rank 0. */
export const assumedDetail = (range: CardDetailRange): CardDetailInput => ({
  level: range.top,
  trained: range.trainable,
  masterRank: 0,
  skillLevel: range.skillTop,
  sideStories: range.stories
});

/** `detail` kept inside `range` (a lower cap untrained, the skill's top level, the stories). */
export const fitDetail = (detail: CardDetailInput, range: CardDetailRange): CardDetailInput => {
  const trained = range.trainable && detail.trained;
  const clamp = (value: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, Math.round(value)));
  return {
    level: clamp(detail.level, 1, levelCap(range, trained)),
    trained,
    masterRank: clamp(detail.masterRank, 0, MAX_MASTER_RANK),
    skillLevel: clamp(detail.skillLevel, 1, range.skillTop),
    sideStories: clamp(detail.sideStories, 0, range.stories)
  };
};

export type DetailStats = {
  readonly performance: number;
  readonly technique: number;
  readonly stamina: number;
  readonly total: number;
};

type Stats = { performance: number; technique: number; stamina: number };

/**
 * The card's power as the visitor has it: its level's figures, plus training, the side stories
 * read and what each master rank up to its own adds (`masterRankBonuses`, rank 1 first).
 */
export const detailStats = (
  powers: readonly CardPower[],
  episodes: readonly Pick<CardEpisode, "bonus">[],
  trainingBonus: Stats | null,
  masterRankBonuses: readonly Stats[],
  detail: CardDetailInput
): DetailStats | null => {
  const at =
    powers.find((power) => power.level === detail.level) ??
    powers.filter((power) => power.level <= detail.level).at(-1);
  if (!at) return null;
  const extra: Stats[] = [
    ...(detail.trained && trainingBonus ? [trainingBonus] : []),
    ...episodes.slice(0, detail.sideStories).map((episode) => episode.bonus),
    ...masterRankBonuses.slice(0, detail.masterRank)
  ];
  const sum = extra.reduce(
    (total, add) => ({
      performance: total.performance + add.performance,
      technique: total.technique + add.technique,
      stamina: total.stamina + add.stamina
    }),
    { performance: at.performance, technique: at.technique, stamina: at.stamina }
  );
  return { ...sum, total: sum.performance + sum.technique + sum.stamina };
};
