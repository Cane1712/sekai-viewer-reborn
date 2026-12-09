import { getMusicsByRegionList } from "@platform/sekai-master-api-sdk";
import {
  makeRegionChartKey,
  MUSIC_META_DIFFICULTIES,
  type YieldRegion
} from "#lib/music-recommender.js";
import { getCachedMetadata } from "#lib/server/metadata-cache.js";
import { withRequestTimeout } from "#lib/server/network.js";
import { supportedRegions, type SupportedRegion } from "#lib/regions.js";

export type RegionCharts =
  { status: "available"; charts: ReadonlySet<string> } | { status: "unavailable" };

export type RegionChartLoader = (region: YieldRegion) => Promise<RegionCharts>;

/** What the result list shows for a song: its title, jacket, and the level of each chart. */
export type RegionSong = {
  title: string | null;
  assetBundleName: string | null;
  levels: Readonly<Record<string, number>>;
  /** Regions that hold the song; the jacket loads from JP when JP holds it. */
  availableRegions: SupportedRegion[];
};

export type RegionSongs =
  { status: "available"; songs: ReadonlyMap<number, RegionSong> } | { status: "unavailable" };

export type RegionSongLoader = (region: YieldRegion) => Promise<RegionSongs>;

type RegionMusicList =
  | { status: "available"; charts: ReadonlySet<string>; songs: ReadonlyMap<number, RegionSong> }
  | { status: "unavailable" };

const REGION_CHARTS_TTL_MS = 5 * 60 * 1000;
const PAGE_SIZE = 1000;
// A region lists a few hundred songs; the cap only stops a malformed pagination loop.
const MAX_PAGES = 20;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const readMusicId = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
  return null;
};

const readDifficultyName = (value: unknown): string | null =>
  typeof value === "string" &&
  (MUSIC_META_DIFFICULTIES as readonly string[]).includes(value.trim().toLowerCase())
    ? value.trim().toLowerCase()
    : null;

const readText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

const readRegions = (value: unknown): SupportedRegion[] =>
  Array.isArray(value) ? supportedRegions.filter((region) => value.includes(region)) : [];

const readLevel = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

/**
 * Adds the charts and display details of one list item, or returns false when the item is
 * malformed. A missing title, jacket, or level only leaves that detail out.
 */
const addItem = (item: unknown, charts: Set<string>, songs: Map<number, RegionSong>): boolean => {
  const source = record(item);
  const musicId = readMusicId(source?.id);
  const difficulties = source?.difficulties;
  if (musicId === null || !Array.isArray(difficulties)) return false;
  const levels: Record<string, number> = {};
  for (const entry of difficulties) {
    const difficulty = readDifficultyName(record(entry)?.musicDifficulty);
    if (difficulty === null) return false;
    charts.add(makeRegionChartKey(musicId, difficulty));
    const level = readLevel(record(entry)?.playLevel);
    if (level !== null) levels[difficulty] = level;
  }
  songs.set(musicId, {
    title: readText(source?.title),
    assetBundleName: readText(source?.assetbundleName),
    levels,
    availableRegions: readRegions(source?.availableRegions)
  });
  return true;
};

type ListPage = { items: unknown[]; hasNext: boolean };

const readListPage = (result: unknown): ListPage | null => {
  const envelope = record(result);
  if (envelope === null || envelope.error) return null;
  const payload = record(envelope.data);
  const items = payload?.items;
  if (!Array.isArray(items)) return null;
  return { items, hasNext: record(payload?.pagination)?.has_next === true };
};

const fetchRegionMusicList = async (
  baseUrl: string,
  region: YieldRegion
): Promise<RegionMusicList> => {
  const charts = new Set<string>();
  const songs = new Map<number, RegionSong>();
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await withRequestTimeout((signal) =>
        getMusicsByRegionList({
          baseUrl,
          path: { region },
          query: { page, page_size: PAGE_SIZE },
          signal
        })
      );
      const parsed = readListPage(result);
      if (!parsed?.items.every((item) => addItem(item, charts, songs))) {
        return { status: "unavailable" };
      }
      if (!parsed.hasNext)
        return charts.size > 0 ? { status: "available", charts, songs } : { status: "unavailable" };
    }
  } catch {
    return { status: "unavailable" };
  }
  return { status: "unavailable" };
};

const loadRegionMusicList = (baseUrl: string, region: YieldRegion): Promise<RegionMusicList> =>
  getCachedMetadata(
    `region-charts|${baseUrl}|${region}`,
    () => fetchRegionMusicList(baseUrl, region),
    REGION_CHARTS_TTL_MS,
    (value) => value.status === "available"
  );

/**
 * The charts a region's master data lists, read from the master API. Any failed, malformed, or
 * empty answer is "unavailable": a partial list would silently drop songs from the ranking.
 */
export const loadRegionCharts = async (
  baseUrl: string,
  region: YieldRegion
): Promise<RegionCharts> => {
  const list = await loadRegionMusicList(baseUrl, region);
  return list.status === "available"
    ? { status: "available", charts: list.charts }
    : { status: "unavailable" };
};

/**
 * Song titles, jackets, and chart levels from the same cached list as `loadRegionCharts`, for
 * display only: the ranking never depends on them.
 */
export const loadRegionSongs = async (
  baseUrl: string,
  region: YieldRegion
): Promise<RegionSongs> => {
  const list = await loadRegionMusicList(baseUrl, region);
  return list.status === "available"
    ? { status: "available", songs: list.songs }
    : { status: "unavailable" };
};
