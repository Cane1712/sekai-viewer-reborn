// The master API's song list has no note counts, so the raw `musicDifficulties` table is read
// once an hour and reduced to one number per chart.

import { makeRegionChartKey, type YieldRegion } from "#tools/lib/music-recommender.js";
import { getCachedMetadata } from "#tools/lib/server/metadata-cache.js";
import { createRawTableFetcher, type RawTableFetcher } from "#classic/server/team-builder.js";

/** Note count by `makeRegionChartKey(musicId, difficulty)`. */
export type MusicNoteCounts = ReadonlyMap<string, number>;

/** Null when the table could not be read. */
export type MusicNoteCountLoader = (region: YieldRegion) => Promise<MusicNoteCounts | null>;

const NOTE_COUNTS_TTL_MS = 60 * 60 * 1000;
const FAILURE_RETRY_MS = 60 * 1000;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** Rows without a usable count are left out. */
export const readMusicNoteCounts = (rows: unknown): MusicNoteCounts | null => {
  if (!Array.isArray(rows)) return null;
  const counts = new Map<string, number>();
  for (const row of rows) {
    const source = record(row);
    const musicId = source?.musicId;
    const difficulty = source?.musicDifficulty;
    const count = source?.totalNoteCount;
    if (
      typeof musicId === "number" &&
      Number.isSafeInteger(musicId) &&
      typeof difficulty === "string" &&
      typeof count === "number" &&
      Number.isSafeInteger(count) &&
      count >= 0
    ) {
      counts.set(makeRegionChartKey(musicId, difficulty.trim().toLowerCase()), count);
    }
  }
  return counts.size > 0 ? counts : null;
};

/** A region whose table could not be read is not asked again for a minute. */
export const createMusicNoteCountLoader = (
  fetchTable: RawTableFetcher = createRawTableFetcher(),
  now: () => number = Date.now
): MusicNoteCountLoader => {
  const retryAt = new Map<YieldRegion, number>();
  return async (region) => {
    if ((retryAt.get(region) ?? 0) > now()) return null;
    const counts = await getCachedMetadata(
      `music-note-counts|${region}`,
      async () => readMusicNoteCounts(await fetchTable(region, "musicDifficulties")),
      NOTE_COUNTS_TTL_MS,
      (value) => value !== null
    ).catch(() => null);
    if (counts === null) retryAt.set(region, now() + FAILURE_RETRY_MS);
    return counts;
  };
};
