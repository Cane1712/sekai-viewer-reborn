// Gacha rates from master data: a card's chance per pull is its rarity's rate × its weight ÷ the
// sum of the weights of that rarity's cards. A ten-pull with a guarantee ("over_rarity_3_once")
// re-draws its 10th card from the guarantee rates when the first nine are all below the
// guaranteed rarity: that rarity takes the share of every rarity under it.
import type { GachaBehavior, GachaPoolEntry, GachaRarityRate } from "./gachas.js";

/** A rarity's share of a pull, from 0 to 1. */
export type RarityShare = { readonly rarity: string; readonly share: number };

/** 1–4 for ★1–★4; birthday cards count as ★4, as in the game's guarantees. */
export const rarityRank = (rarity: string | null | undefined): number => {
  if (rarity === "rarity_birthday") return 4;
  const level = /^rarity_([1-4])$/.exec(rarity ?? "")?.[1];
  return level === undefined ? 0 : Number(level);
};

/** The normal roll's rarity shares, highest rarity first. */
export const normalShares = (rates: readonly GachaRarityRate[]): RarityShare[] => {
  const normal = rates.filter((rate) => rate.lotteryType === "normal");
  return (normal.length > 0 ? normal : rates)
    .map((rate) => ({ rarity: rate.rarity, share: rate.rate / 100 }))
    .sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity));
};

/**
 * The rarity a ten-pull guarantees for its 10th card: 3, 4, or 0 without a guarantee. The
 * ten-pulls anyone can repeat decide it; limited steps count only when there is nothing else.
 */
export const guaranteeLevel = (behaviors: readonly GachaBehavior[]): number => {
  const all = behaviors.filter((behavior) => behavior.spinCount >= 10);
  // A limited step (a once-only paid ten-pull) does not set the guarantee of the others.
  const open = all.filter((behavior) => behavior.executeLimit === null);
  const tenPulls = open.length > 0 ? open : all;
  if (tenPulls.some((behavior) => behavior.type === "over_rarity_4_once")) return 4;
  if (tenPulls.some((behavior) => behavior.type === "over_rarity_3_once")) return 3;
  return 0;
};

/** The 10th card's shares under a guarantee, or null without one. */
export const guaranteedShares = (
  shares: readonly RarityShare[],
  level: number
): RarityShare[] | null => {
  if (level === 0) return null;
  const below = shares
    .filter((rate) => rarityRank(rate.rarity) < level)
    .reduce((sum, rate) => sum + rate.share, 0);
  const target = `rarity_${level}`;
  // A guarantee whose rarity is not in the gacha leaves the shares as they are.
  if (!shares.some((rate) => rate.rarity === target)) return [...shares];
  return shares.map((rate) => ({
    rarity: rate.rarity,
    share:
      rate.rarity === target ? rate.share + below : rarityRank(rate.rarity) < level ? 0 : rate.share
  }));
};

export type PoolCard<M> = M & {
  readonly weight: number;
  readonly rarity: string;
  readonly pickup: boolean;
  /** Chance per pull, 0–1. */
  readonly chance: number;
  /** Chance as a guaranteed 10th card. */
  readonly guaranteedChance: number;
};

export type PoolRarity = {
  readonly rarity: string;
  readonly share: number;
  readonly count: number;
  readonly weight: number;
};

export type GachaPool<M> = {
  readonly cards: readonly PoolCard<M>[];
  readonly shares: readonly RarityShare[];
  readonly guaranteed: readonly RarityShare[] | null;
  readonly level: number;
  /** Rarities with at least one card, highest first. */
  readonly rarities: readonly PoolRarity[];
  /** Pool entries left out because their card is unknown. */
  readonly unknown: number;
};

/**
 * Every drawable card of the pool with its chance per pull. `meta` gives each card's rarity;
 * cards it does not know are counted in `unknown`.
 */
export const buildGachaPool = <M extends { readonly id: number; readonly rarity: string | null }>(
  entries: readonly GachaPoolEntry[],
  meta: ReadonlyMap<number, M>,
  rates: readonly GachaRarityRate[],
  pickupIds: readonly number[],
  level: number
): GachaPool<M> => {
  const shares = normalShares(rates);
  const guaranteed = guaranteedShares(shares, level);
  const shareOf = (list: readonly RarityShare[] | null, rarity: string): number =>
    list?.find((rate) => rate.rarity === rarity)?.share ?? 0;
  const known: { card: M; weight: number; rarity: string }[] = [];
  let unknown = 0;
  for (const entry of entries) {
    const card = meta.get(entry.cardId);
    if (!card?.rarity) {
      unknown += 1;
      continue;
    }
    if (shareOf(shares, card.rarity) > 0)
      known.push({ card, weight: entry.weight, rarity: card.rarity });
  }
  const weightBy = new Map<string, number>();
  const countBy = new Map<string, number>();
  for (const { rarity, weight } of known) {
    weightBy.set(rarity, (weightBy.get(rarity) ?? 0) + weight);
    countBy.set(rarity, (countBy.get(rarity) ?? 0) + 1);
  }
  const pickups = new Set(pickupIds);
  const cards = known.map(({ card, weight, rarity }) => {
    const part = weight / (weightBy.get(rarity) ?? weight);
    return {
      ...card,
      weight,
      rarity,
      pickup: pickups.has(card.id),
      chance: shareOf(shares, rarity) * part,
      guaranteedChance: (guaranteed ? shareOf(guaranteed, rarity) : shareOf(shares, rarity)) * part
    };
  });
  return {
    cards,
    shares,
    guaranteed,
    level,
    rarities: shares
      .filter((rate) => (countBy.get(rate.rarity) ?? 0) > 0)
      .map((rate) => ({
        rarity: rate.rarity,
        share: rate.share,
        count: countBy.get(rate.rarity) ?? 0,
        weight: weightBy.get(rate.rarity) ?? 0
      })),
    unknown
  };
};

/** The cards one wants, as chances per pull (disjoint cards add up). */
export type PullTarget = {
  /** Chance a normal pull is one of them. */
  readonly chance: number;
  /** Chance a guaranteed 10th card is one of them. */
  readonly guaranteedChance: number;
  /** Chance a normal pull is one of them and below the guaranteed rarity. */
  readonly chanceBelow: number;
};

export const pullTarget = <M>(cards: readonly PoolCard<M>[], level: number): PullTarget => ({
  chance: cards.reduce((sum, card) => sum + card.chance, 0),
  guaranteedChance: cards.reduce((sum, card) => sum + card.guaranteedChance, 0),
  chanceBelow: cards
    .filter((card) => rarityRank(card.rarity) < level)
    .reduce((sum, card) => sum + card.chance, 0)
});

/** Chance a normal pull is below the guaranteed rarity. */
export const shareBelow = (shares: readonly RarityShare[], level: number): number =>
  shares
    .filter((rate) => rarityRank(rate.rarity) < level)
    .reduce((sum, rate) => sum + rate.share, 0);

/**
 * Chance of at least one of the target cards in `pulls` pulls, made as ten-pulls (and singles
 * for the rest). With a guarantee, a ten-pull's 10th card is re-drawn when the first nine are
 * all below the guaranteed rarity:
 * P(none in ten) = (B − c)⁹ · (1 − g) + ((1 − q)⁹ − (B − c)⁹) · (1 − q),
 * where q is the chance per pull, g the chance as a guaranteed card, B the chance of a pull
 * below the guaranteed rarity and c the target's part of it.
 */
export const chanceAtLeastOne = (
  target: PullTarget,
  pulls: number,
  guarantee: { readonly level: number; readonly below: number } | null = null
): number => {
  const q = Math.min(1, Math.max(0, target.chance));
  const single = 1 - q;
  if (!guarantee || guarantee.level === 0) return 1 - single ** pulls;
  const allBelow = Math.max(0, guarantee.below - target.chanceBelow) ** 9;
  const noneInTen = allBelow * (1 - target.guaranteedChance) + (single ** 9 - allBelow) * single;
  const tens = Math.floor(pulls / 10);
  return 1 - noneInTen ** tens * single ** (pulls - tens * 10);
};

const pick = <T>(items: readonly T[], weightOf: (item: T) => number, random: () => number) => {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  if (total <= 0) return null;
  let roll = random() * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll < 0) return item;
  }
  return items.at(-1) ?? null;
};

/**
 * Simulated pulls with the pool's rates and weights, as ten-pulls when the gacha has a
 * guarantee. Only rarities with cards are drawn.
 */
export const simulatePulls = <M>(
  pool: GachaPool<M>,
  count: number,
  random: () => number = Math.random
): PoolCard<M>[] => {
  const byRarity = new Map<string, PoolCard<M>[]>();
  for (const card of pool.cards) {
    byRarity.set(card.rarity, [...(byRarity.get(card.rarity) ?? []), card]);
  }
  const drawable = (list: readonly RarityShare[]) =>
    list.filter((rate) => (byRarity.get(rate.rarity)?.length ?? 0) > 0);
  const normal = drawable(pool.shares);
  const guaranteed = pool.guaranteed ? drawable(pool.guaranteed) : null;
  const result: PoolCard<M>[] = [];
  let belowInRow = 0;
  for (let index = 0; index < count; index += 1) {
    if (index % 10 === 0) belowInRow = 0;
    const useGuarantee = guaranteed !== null && index % 10 === 9 && belowInRow === 9;
    const rarity = pick(useGuarantee ? guaranteed : normal, (rate) => rate.share, random);
    if (!rarity) break;
    const card = pick(byRarity.get(rarity.rarity) ?? [], (item) => item.weight, random);
    if (!card) break;
    result.push(card);
    if (rarityRank(card.rarity) < pool.level) belowInRow += 1;
  }
  return result;
};
