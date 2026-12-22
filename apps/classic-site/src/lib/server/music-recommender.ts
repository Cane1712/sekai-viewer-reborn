// Reborn's page loader, with the classic additions: the Multi mode, and on each result the lowest
// score and the note count.
import {
  loadMusicRecommenderPageData as loadRebornPageData,
  type MusicMetaFetcher,
  type MusicRecommenderPageData as RebornPageData
} from "#tools/lib/server/music-recommender.js";
import type { RegionBoostLoader } from "#tools/lib/server/region-boosts.js";
import type { RegionChartLoader, RegionSongLoader } from "#tools/lib/server/region-charts.js";
import {
  MULTI_YIELD_MODE,
  calculateLowestSoloScore,
  makeRegionChartKey,
  type MusicMeta
} from "#classic/music-recommender/music-recommender.js";
import { withServerSongData } from "#classic/server/best-assets.js";
import {
  createMusicNoteCountLoader,
  type MusicNoteCountLoader
} from "#classic/server/music-note-counts.js";

export {
  parseMusicRecommenderQuery,
  type MusicMetaFetcher,
  type MusicRecommenderMetric,
  type MusicRecommenderPageInputs,
  type MusicRecommenderPlanData,
  type MusicRecommenderPlanUnavailableReason,
  type PlanLiveBonus,
  type PlanPlayTime
} from "#tools/lib/server/music-recommender.js";

/** What the classic table adds to each of Reborn's results. */
export type ClassicResultDetails = {
  /** The same formula with the worst skill order; null for Multi. */
  lowScore: number | null;
  /** Null when the master table could not be read. */
  noteCount: number | null;
};

export type MusicRecommenderPageData = RebornPageData<ClassicResultDetails>;
export type MusicRecommenderResultItem = MusicRecommenderPageData["items"][number];

const defaultNoteCountLoader: MusicNoteCountLoader = createMusicNoteCountLoader();

/** How long the results wait for the note counts. */
export const NOTE_COUNT_WAIT_MS = 2000;

/** Null when `promise` rejects or has not settled after `ms`. */
const withinDeadline = <T>(promise: Promise<T>, ms: number): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promise.catch(() => null), deadline]).finally(() => clearTimeout(timer));
};

/** Builds the serializable page contract; only ranked results leave the server. */
export const loadMusicRecommenderPageData = (
  searchParams: URLSearchParams,
  fetcher: MusicMetaFetcher,
  now?: () => Date,
  loadCharts?: RegionChartLoader,
  loadBoosts?: RegionBoostLoader,
  loadSongs?: RegionSongLoader,
  loadNoteCounts: MusicNoteCountLoader = defaultNoteCountLoader
): Promise<MusicRecommenderPageData> =>
  loadRebornPageData<ClassicResultDetails>(
    searchParams,
    withServerSongData(fetcher),
    now,
    loadCharts,
    loadBoosts,
    loadSongs,
    {
      mode: MULTI_YIELD_MODE,
      describeResults: async ({ region, items, inputs }) => {
        // Note counts only label the rows: started with the plan, and given up on (the read goes
        // on to fill the cache) when they are not there in time.
        const noteCounts = await withinDeadline(loadNoteCounts(region), NOTE_COUNT_WAIT_MS);
        const metas = new Map<string, MusicMeta>(
          items.map((meta) => [makeRegionChartKey(meta.musicId, meta.difficulty), meta])
        );
        return ({ music }) => {
          const chartKey = makeRegionChartKey(music.musicId, music.difficulty);
          const meta = metas.get(chartKey);
          return {
            lowScore: meta === undefined ? null : calculateLowestSoloScore(meta, inputs),
            noteCount: noteCounts?.get(chartKey) ?? null
          };
        };
      }
    }
  );
