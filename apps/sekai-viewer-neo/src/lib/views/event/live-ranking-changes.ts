// What changed between two ranking snapshots (DESIGN.md › Event › Ranking): who moved and whose
// score changed, for the live ranking (`live-ranking.svelte.ts`).
import type { RankingTier } from "#lib/server/loaders/events.js";

/**
 * A key per place that follows the player between snapshots: sekai-api gives no player id, so
 * the name, with its occurrence for repeated names; the rank for a nameless place.
 */
export const playerKeys = (tiers: readonly RankingTier[]): string[] => {
  const seen: Record<string, number> = {};
  return tiers.map((tier) => {
    if (!tier.name) return `#${tier.rank}`;
    const count = (seen[tier.name] = (seen[tier.name] ?? 0) + 1);
    return `${tier.name}\u0000${count}`;
  });
};

export type TierChange = {
  /** Places gained (positive) or lost (negative) since the last snapshot; null when new. */
  readonly moved: number | null;
  /** Whether the score differs from the last snapshot's. */
  readonly scored: boolean;
};

/** Each place's change since `previous`, by key (`playerKeys` of `next`). */
export const tierChanges = (
  previous: readonly RankingTier[],
  next: readonly RankingTier[]
): Map<string, TierChange> => {
  const before = new Map(playerKeys(previous).map((key, index) => [key, previous[index]]));
  return new Map(
    playerKeys(next).map((key, index) => {
      const tier = next[index];
      const old = before.get(key);
      return [
        key,
        {
          moved: old ? old.rank - tier.rank : null,
          scored: old ? old.score !== tier.score : true
        }
      ];
    })
  );
};

/** Border changes by rank: a border's place never moves, only its score. */
export const borderChanges = (
  previous: readonly RankingTier[],
  next: readonly RankingTier[]
): Set<number> => {
  const before = new Map(previous.map((tier) => [tier.rank, tier.score]));
  return new Set(
    next.filter((tier) => before.get(tier.rank) !== tier.score).map((tier) => tier.rank)
  );
};
