/** In-game difficulty order, easiest first. */
export const MUSIC_DIFFICULTY_ORDER: readonly string[] = [
  "easy",
  "normal",
  "hard",
  "expert",
  "master",
  "append"
];

const getDifficultyRank = (difficulty: string): number => {
  const index = MUSIC_DIFFICULTY_ORDER.indexOf(difficulty);
  return index === -1 ? MUSIC_DIFFICULTY_ORDER.length : index;
};

/** A copy sorted into game order; unknown difficulties go last in their given order. */
export const sortByMusicDifficulty = <T extends { difficulty: string }>(items: readonly T[]): T[] =>
  [...items].sort(
    (left, right) => getDifficultyRank(left.difficulty) - getDifficultyRank(right.difficulty)
  );

/**
 * The `music-difficulty-*` class that sets the difficulty colours for the
 * `music-difficulty-badge` utility; empty for an unknown difficulty, which then
 * falls back to the neutral badge colours.
 */
export const getMusicDifficultyClass = (difficulty: string): string =>
  MUSIC_DIFFICULTY_ORDER.includes(difficulty) ? `music-difficulty-${difficulty}` : "";

/** Note count as a whole percentage of the largest count, for a relative bar (0 when there is none). */
export const getNoteCountShare = (noteCount: number, maxNoteCount: number): number => {
  if (!Number.isFinite(noteCount) || !Number.isFinite(maxNoteCount) || maxNoteCount <= 0) {
    return 0;
  }

  return Math.round((Math.min(Math.max(noteCount, 0), maxNoteCount) / maxNoteCount) * 100);
};
