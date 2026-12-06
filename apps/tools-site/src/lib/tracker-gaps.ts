export type TrackerRankGap = Readonly<{ aboveRank: number; points: number }>;

type GapRow = Readonly<{ ladderRank: number; score: number | null }>;

/**
 * For each row, the points it trails the nearest row above it in the list that has a score.
 * Rows are expected in ladder order (rank 1 first). A row without a score, or with no scored
 * row above it, has no gap.
 */
export const getTrackerRankGaps = (rows: readonly GapRow[]): (TrackerRankGap | null)[] => {
  let above: { ladderRank: number; score: number } | null = null;
  return rows.map(({ ladderRank, score }) => {
    if (score === null) return null;
    const gap: TrackerRankGap | null =
      above === null
        ? null
        : { aboveRank: above.ladderRank, points: Math.max(0, above.score - score) };
    above = { ladderRank, score };
    return gap;
  });
};
