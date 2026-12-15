// Gacha rate table and simulator over the rarity rates and the card pool of the probability
// endpoint.

export type RateInput = {
  cardRarityType: string | null;
  rate: number | null;
  lotteryType?: string | null;
};

export type RarityRate = { rarityType: string; rate: number };

export type BehaviorInput = {
  gachaBehaviorType: string | null;
  spinCount?: number | null;
  costResourceType?: string | null;
  costResourceQuantity?: number | null;
};

export type PoolCard = { cardId: string; weight: number; rarityType: string };

/** `rarity_4` → 4; birthday cards count as 4 for guarantees, as in the game. */
export const rarityValue = (rarityType: string | null | undefined): number => {
  if (rarityType === "rarity_birthday") return 4;
  const value = Number(rarityType?.split("_")[1]);
  return Number.isInteger(value) ? value : 0;
};

/** The normal roll's rates per rarity, highest first, without empty rarities. */
export const normalRarityRates = (rates: readonly RateInput[]): RarityRate[] => {
  const normal = rates.filter((rate) => !rate.lotteryType || rate.lotteryType === "normal");
  return (normal.length > 0 ? normal : rates)
    .flatMap((rate) =>
      rate.cardRarityType && rate.rate !== null && rate.rate > 0
        ? [{ rarityType: rate.cardRarityType, rate: rate.rate }]
        : []
    )
    .sort((a, b) => b.rate - a.rate);
};

/** The guarantee level of the gacha's draw options: 3, 4, or 0 without a guarantee. */
export const guaranteeLevelOf = (behaviors: readonly BehaviorInput[]): number => {
  if (behaviors.some((behavior) => behavior.gachaBehaviorType === "over_rarity_3_once")) return 3;
  if (behaviors.some((behavior) => behavior.gachaBehaviorType === "over_rarity_4_once")) return 4;
  return 0;
};

/**
 * The tenth roll's rates under a guarantee: the guaranteed rarity
 * takes the share of every rarity up to it, lower rarities drop to 0 and higher ones keep
 * their rate. Null without a guarantee.
 */
export const guaranteedRarityRates = (
  rates: readonly RarityRate[],
  level: number
): number[] | null => {
  if (level === 0) return null;
  const guaranteedType = `rarity_${level}`;
  const isBelow = (rate: RarityRate): boolean =>
    rate.rarityType !== "rarity_birthday" && rarityValue(rate.rarityType) < level;
  // The rates are in probability order, which need not be rarity order.
  const belowShare = rates.filter(isBelow).reduce((sum, rate) => sum + rate.rate, 0);
  return rates.map((rate) => {
    if (rate.rarityType === guaranteedType) return rate.rate + belowShare;
    return isBelow(rate) ? 0 : rate.rate;
  });
};

/** The card pools per rarity (normal pool: wish-only cards are left out when possible). */
export const buildPools = (
  cards: readonly {
    cardId: string | null;
    weight: number | null;
    rarityType: string | null;
    isWish?: boolean | null;
  }[]
): Map<string, PoolCard[]> => {
  const valid = cards.flatMap((card) =>
    card.cardId && card.rarityType && card.weight !== null && card.weight > 0
      ? [
          {
            cardId: card.cardId,
            weight: card.weight,
            rarityType: card.rarityType,
            wish: card.isWish
          }
        ]
      : []
  );
  const normal = valid.filter((card) => card.wish !== true);
  const pools = new Map<string, PoolCard[]>();
  for (const card of normal.length > 0 ? normal : valid) {
    const pool = pools.get(card.rarityType) ?? [];
    pool.push({ cardId: card.cardId, weight: card.weight, rarityType: card.rarityType });
    pools.set(card.rarityType, pool);
  }
  return pools;
};

const pickIndex = (weights: readonly number[], random: () => number): number => {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return -1;
  let roll = random() * total;
  for (let index = 0; index < weights.length; index += 1) {
    roll -= weights[index];
    if (roll < 0) return index;
  }
  return weights.length - 1;
};

export type SimulationResult = {
  cards: PoolCard[];
  /** Draws per rarity, in the order of `rates`. */
  counts: number[];
};

/**
 * One use of a draw option: `spinCount` rolls; with a guarantee, a tenth
 * roll after nine below the guaranteed rarity uses the guaranteed rates.
 */
export const simulateDraw = (
  behavior: BehaviorInput,
  rates: readonly RarityRate[],
  pools: ReadonlyMap<string, readonly PoolCard[]>,
  random: () => number = Math.random
): SimulationResult => {
  const spins = Math.max(1, behavior.spinCount ?? 1);
  const level =
    behavior.gachaBehaviorType === "over_rarity_3_once"
      ? 3
      : behavior.gachaBehaviorType === "over_rarity_4_once"
        ? 4
        : 0;
  // A rarity without a drawable card is never rolled, so every roll yields a card.
  const drawable = rates.map((rate) => (pools.get(rate.rarityType)?.length ?? 0) > 0);
  const guaranteed = guaranteedRarityRates(rates, level)?.map((weight, index) =>
    drawable[index] ? weight : 0
  );
  const normalWeights = rates.map((rate, index) => (drawable[index] ? rate.rate : 0));
  const counts = rates.map(() => 0);
  const cards: PoolCard[] = [];
  let belowGuarantee = 0;
  for (let index = 0; index < spins; index += 1) {
    if (index % 10 === 0) belowGuarantee = 0;
    const useGuarantee = guaranteed !== undefined && index % 10 === 9 && belowGuarantee === 9;
    const rarityIndex = pickIndex(useGuarantee ? guaranteed : normalWeights, random);
    if (rarityIndex < 0) continue;
    counts[rarityIndex] += 1;
    const pool = pools.get(rates[rarityIndex].rarityType) ?? [];
    const cardIndex = pickIndex(
      pool.map((card) => card.weight),
      random
    );
    if (cardIndex >= 0) cards.push(pool[cardIndex]);
    if (level > 0 && rarityValue(rates[rarityIndex].rarityType) < level) belowGuarantee += 1;
  }
  return { cards, counts };
};

/** A card's share of its rarity's rate, as "x.xxx %" (null when unknown). */
export const cardRate = (
  card: { weight: number | null; rarityType: string | null },
  rates: readonly RarityRate[],
  rateValues: readonly number[],
  pools: ReadonlyMap<string, readonly PoolCard[]>
): number | null => {
  const index = rates.findIndex((rate) => rate.rarityType === card.rarityType);
  if (index < 0 || card.weight === null) return null;
  const total = (pools.get(rates[index].rarityType) ?? []).reduce((sum, c) => sum + c.weight, 0);
  if (total <= 0) return null;
  return Math.round((card.weight / total) * rateValues[index] * 1000) / 1000;
};

/** Marks the cards of one draw that were not drawn before in this session ("NEW"). */
export const markNewCards = <T extends { cardId: string }>(
  cards: readonly T[],
  seen: ReadonlySet<string>
): { cards: (T & { isNew: boolean })[]; seen: Set<string> } => {
  const next = new Set(seen);
  const marked = cards.map((card) => {
    const isNew = !next.has(card.cardId);
    next.add(card.cardId);
    return { ...card, isNew };
  });
  return { cards: marked, seen: next };
};

export type SegmentRateRow = {
  lotteryType: string;
  rates: RarityRate[];
};

/**
 * The rates of the draw segments beside the normal roll (wish, selection slots), one row per
 * segment in first-seen order, each rarity highest rate first.
 */
export const segmentRateRows = (rates: readonly RateInput[]): SegmentRateRow[] => {
  const rows = new Map<string, RarityRate[]>();
  for (const rate of rates) {
    const lotteryType = rate.lotteryType?.trim().toLowerCase();
    if (!lotteryType || lotteryType === "normal") continue;
    if (!rate.cardRarityType || rate.rate === null || rate.rate <= 0) continue;
    const row = rows.get(lotteryType) ?? [];
    row.push({ rarityType: rate.cardRarityType, rate: rate.rate });
    rows.set(lotteryType, row);
  }
  return [...rows].map(([lotteryType, row]) => ({
    lotteryType,
    rates: row.sort((a, b) => b.rate - a.rate)
  }));
};

/** True when a 4-star rate is a selection-slot rate (shows the rate-choice note). */
export const hasRateChoiceRarity4 = (rates: readonly RateInput[]): boolean =>
  rates.some(
    (rate) =>
      rate.cardRarityType?.trim().toLowerCase() === "rarity_4" &&
      (rate.lotteryType?.trim().toLowerCase().startsWith("rate_choice_") ?? false)
  );

/** Probability text: "<0.0001%" for tiny values, 4 decimals under 0.01, else 2. */
export const formatProbability = (value: number): string =>
  value > 0 && value < 0.0001 ? "<0.0001%" : `${value.toFixed(value < 0.01 ? 4 : 2)}%`;

export type ProbabilityLine = { lotteryType: string | null; text: string };

/**
 * The lines shown under a card in the pool dialog, from the probability endpoint: the base
 * segment's probability (the wish segment named), each selection-slot segment named, and the
 * diagnostic when no probability resolves. The guaranteed share is the base probability scaled
 * by the tenth roll's rate over the normal rate of the card's rarity.
 */
export const cardProbabilityLines = (
  card: {
    rarityType: string | null;
    isWish: boolean | null;
    probability: number | null;
    probabilitySegments?: readonly {
      lotteryType: string;
      probability: number | null;
      conditional: boolean;
    }[];
    diagnostic?: string;
  },
  rates: readonly RarityRate[],
  guaranteed: readonly number[] | null,
  guaranteeLevel: number
): { lines: ProbabilityLine[]; diagnostic: string | null } => {
  const lines: ProbabilityLine[] = [];
  // An older payload without segments still has the base probability.
  const segments = card.probabilitySegments ?? [
    {
      lotteryType: card.isWish ? "categorized_wish" : "normal",
      probability: card.probability ?? null,
      conditional: false
    }
  ];
  for (const segment of segments) {
    if (typeof segment.probability !== "number") continue;
    if (!segment.conditional) {
      lines.push({
        lotteryType: card.isWish ? segment.lotteryType : null,
        text: formatProbability(segment.probability)
      });
      const index = rates.findIndex((rate) => rate.rarityType === card.rarityType);
      if (
        !card.isWish &&
        guaranteed &&
        guaranteeLevel > 0 &&
        index >= 0 &&
        rarityValue(card.rarityType) >= guaranteeLevel &&
        rates[index].rate > 0
      ) {
        const share = (segment.probability * (guaranteed[index] ?? 0)) / rates[index].rate;
        lines.push({ lotteryType: "guaranteed", text: formatProbability(share) });
      }
    } else {
      lines.push({
        lotteryType: segment.lotteryType,
        text: formatProbability(segment.probability)
      });
    }
  }
  return {
    lines,
    diagnostic:
      lines.length === 0 && card.diagnostic && card.diagnostic !== "none" ? card.diagnostic : null
  };
};
