// Me › Clears: how many songs of each difficulty the visitor has cleared, full-comboed and
// all-perfected (`LocalData.clears`), and the songs a filter leaves. Pure helpers.
import {
  musicDifficulties,
  type MusicDifficulty,
  type MusicDifficultyName
} from "@platform/sekai-domain";
import { clearKey, type ClearMark, type ClearRecord } from "#lib/local/local-data.js";

export type ClearSong = {
  readonly id: number;
  readonly title: string;
  readonly unit: string | null;
  readonly levels: readonly Pick<MusicDifficulty, "difficulty" | "level" | "plus">[];
};

export type ClearTally = {
  readonly difficulty: MusicDifficultyName;
  /** Songs with this difficulty. */
  readonly total: number;
  /** Marked at least Clear, at least FC, and AP. */
  readonly cleared: number;
  readonly fullCombo: number;
  readonly allPerfect: number;
};

export const clearFilters = ["all", "notFullCombo", "notAllPerfect"] as const;
export type ClearFilter = (typeof clearFilters)[number];

const markOf = (
  clears: Readonly<Record<string, ClearRecord>>,
  musicId: number,
  difficulty: string
): ClearMark | null => clears[clearKey(musicId, difficulty)]?.mark ?? null;

export const clearTallies = (
  songs: readonly ClearSong[],
  clears: Readonly<Record<string, ClearRecord>>
): ClearTally[] =>
  musicDifficulties.map((difficulty) => {
    let total = 0;
    let cleared = 0;
    let fullCombo = 0;
    let allPerfect = 0;
    for (const song of songs) {
      if (!song.levels.some((level) => level.difficulty === difficulty)) continue;
      total += 1;
      const mark = markOf(clears, song.id, difficulty) ?? 0;
      if (mark >= 1) cleared += 1;
      if (mark >= 2) fullCombo += 1;
      if (mark >= 3) allPerfect += 1;
    }
    return { difficulty, total, cleared, fullCombo, allPerfect };
  });

export type ClearRow = {
  readonly song: ClearSong;
  readonly level: number;
  readonly plus: boolean;
  readonly mark: ClearMark | null;
};

/** The songs of one difficulty a filter leaves, hardest first, then newest (higher id). */
export const clearRows = (
  songs: readonly ClearSong[],
  clears: Readonly<Record<string, ClearRecord>>,
  difficulty: MusicDifficultyName,
  filter: ClearFilter
): ClearRow[] => {
  const below = filter === "notFullCombo" ? 2 : filter === "notAllPerfect" ? 3 : Infinity;
  return songs
    .flatMap((song): ClearRow[] => {
      const found = song.levels.find((item) => item.difficulty === difficulty);
      if (!found) return [];
      const { level, plus } = found;
      const mark = markOf(clears, song.id, difficulty);
      return (mark ?? 0) < below ? [{ song, level, plus, mark }] : [];
    })
    .sort((left, right) => right.level - left.level || right.song.id - left.song.id);
};
