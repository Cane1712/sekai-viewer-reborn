type LevelledHonor = { levels: readonly { level: number | null }[] };

/**
 * The highest level any title in a group reaches, for the group's card. Null when no title
 * lists a numbered level.
 */
export const getHonorGroupMaxLevel = (honors: readonly LevelledHonor[]): number | null => {
  let max: number | null = null;
  for (const honor of honors) {
    for (const { level } of honor.levels) {
      if (level !== null && Number.isFinite(level) && (max === null || level > max)) max = level;
    }
  }
  return max;
};
