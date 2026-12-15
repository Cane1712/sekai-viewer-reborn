// Every query, the default one included, filters and sorts the region's cached catalog here: the
// master API breaks release-time ties by the id as text, and the launch-day songs share one
// release time, so its order cannot be paged.
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import {
  createMusicListPage,
  DEFAULT_MUSIC_LIST_PAGE_SIZE,
  fetchMusicCatalog,
  type MusicListItem,
  type MusicListPage,
  type MusicListQueryState as RebornMusicListQueryState
} from "#content/lib/server/music-list.js";
import {
  dateParamEnd,
  dateParamStart,
  isMusicDifficulty,
  type MusicListQueryState,
  type MusicListSortBy
} from "#classic/music-list-query.js";
import { fetchMusicVocalIndex, withMusicVocals } from "./music-list-vocals.js";

export type { MusicListItem };

/** One vocal of a song as the list shows it (agenda view) and filters it (characters). */
export type MusicListVocal = {
  characters: { type: "game" | "outside"; id: number; name: string | null }[];
};

/** A list item with its vocals, as the list page receives it. */
export type MusicListEntry = MusicListItem & { vocals: MusicListVocal[] };

export type MusicVocalIndex = ReadonlyMap<string, MusicListVocal[]>;

export type MusicListEntryPage = Omit<MusicListPage, "items"> & { items: MusicListEntry[] };

const toPublishedMs = (value: string | number | null): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** The play level of one difficulty, or null when the song has no such chart. */
export const getMusicDifficultyLevel = (item: MusicListItem, difficulty: string): number | null => {
  const entry = item.difficultyLevels.find((level) => level.difficulty === difficulty);
  if (!entry) return null;
  const level = Number(entry.level);
  return Number.isFinite(level) ? level : null;
};

/**
 * The character filter: one vocal of the song holds every chosen game character and every
 * chosen outside character. Without the vocal table it falls back to the item's own
 * `vocalCharacters` (any chosen game character).
 */
const matchesVocalFilter = (
  item: MusicListItem,
  query: MusicListQueryState,
  vocals: MusicVocalIndex | null
): boolean => {
  if (query.vocalCharacter.length === 0 && query.outsideCharacter.length === 0) return true;
  if (!vocals) {
    return (
      query.vocalCharacter.length === 0 ||
      query.vocalCharacter.some((value) => item.vocalCharacters.includes(value))
    );
  }
  return (vocals.get(item.id) ?? []).some((vocal) => {
    const game = vocal.characters.filter((c) => c.type === "game").map((c) => String(c.id));
    const outside = vocal.characters.filter((c) => c.type === "outside").map((c) => String(c.id));
    return (
      query.vocalCharacter.every((id) => game.includes(id)) &&
      query.outsideCharacter.every((id) => outside.includes(id))
    );
  });
};

/**
 * The difficulty and level range filter: with a difficulty, the song needs that chart (inside
 * the range when one is set); without one, any chart inside the range.
 */
const matchesDifficultyFilter = (item: MusicListItem, query: MusicListQueryState): boolean => {
  const { difficulty, levelMin, levelMax } = query;
  if (!difficulty && levelMin === null && levelMax === null) {
    return !query.hasAppend || item.difficulties.includes("append");
  }
  const inRange = (level: number): boolean =>
    (levelMin === null || level >= levelMin) && (levelMax === null || level <= levelMax);
  if (isMusicDifficulty(difficulty)) {
    const level = getMusicDifficultyLevel(item, difficulty);
    return level !== null && inRange(level);
  }
  return item.difficultyLevels.some((entry) => {
    const level = Number(entry.level);
    return Number.isFinite(level) && inRange(level);
  });
};

const titleCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Ascending order for one sort key; a song without the sorted chart counts as level -1. */
const compareMusicListItems = (
  left: MusicListItem,
  right: MusicListItem,
  sortBy: MusicListSortBy
): number => {
  switch (sortBy) {
    case "id":
      return Number(left.id) - Number(right.id);
    case "title":
      return titleCollator.compare(left.title, right.title);
    case "publishedAt":
      return (toPublishedMs(left.publishedAt) ?? 0) - (toPublishedMs(right.publishedAt) ?? 0);
    default:
      return (
        (getMusicDifficultyLevel(left, sortBy) ?? -1) -
        (getMusicDifficultyLevel(right, sortBy) ?? -1)
      );
  }
};

/**
 * Filters, sorts and pages the catalog. The title, MV type, creator and older level filters go
 * through `createMusicListPage`; the others and the sorts are applied here.
 */
export const createClassicMusicListPage = (
  catalog: readonly MusicListItem[],
  query: MusicListQueryState,
  page: number,
  pageSize = DEFAULT_MUSIC_LIST_PAGE_SIZE,
  vocals: MusicVocalIndex | null = null
): MusicListPage => {
  const releasedFrom = dateParamStart(query.releasedFrom);
  const releasedBefore = dateParamEnd(query.releasedTo);
  const classicMatches = catalog.filter((item) => {
    if (query.tags.length > 0 && !query.tags.some((tag) => item.tags.includes(tag))) return false;
    if (!matchesVocalFilter(item, query, vocals)) return false;
    if (!matchesDifficultyFilter(item, query)) return false;
    if (releasedFrom !== null || releasedBefore !== null) {
      const published = toPublishedMs(item.publishedAt);
      if (published === null) return false;
      if (releasedFrom !== null && published < releasedFrom) return false;
      if (releasedBefore !== null && published >= releasedBefore) return false;
    }
    return true;
  });
  // Reborn's own filters, over every remaining song (one page holds them all).
  const rebornQuery: RebornMusicListQueryState = {
    sortBy: "id",
    sortOrder: "asc",
    name: query.name,
    categories: query.categories,
    composer: query.composer,
    arranger: query.arranger,
    lyricist: query.lyricist,
    vocalCharacter: [],
    tags: [],
    hasAppend: false,
    regionLimited: query.regionLimited,
    level: query.level,
    spoiler: query.spoiler
  };
  const filtered = createMusicListPage(
    [...classicMatches],
    rebornQuery,
    1,
    Math.max(1, classicMatches.length)
  ).items;

  filtered.sort((left, right) => {
    const compare = compareMusicListItems(left, right, query.sortBy);
    if (compare !== 0) return query.sortOrder === "asc" ? compare : -compare;
    // Ties keep a stable order: the newer song first in descending lists.
    const tie = Number(left.id) - Number(right.id);
    return query.sortOrder === "asc" ? tie : -tie;
  });

  const offset = (page - 1) * pageSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  return {
    items: filtered.slice(offset, offset + pageSize),
    pagination: {
      page,
      pageSize,
      hasNext: page < totalPages,
      total: filtered.length,
      totalPages
    }
  };
};

const needsVocalFilter = (query: MusicListQueryState): boolean =>
  query.vocalCharacter.length > 0 || query.outsideCharacter.length > 0;

/**
 * One page of the list with each song's vocals (for the agenda view's icons). A failed vocal
 * table leaves the icons out (and the character filter falls back to the song's own vocal
 * characters); `onIncomplete` is then called.
 */
export const loadMusicListEntryPage = async (
  baseUrl: string,
  region: SupportedRegion,
  query: MusicListQueryState,
  page: number,
  onIncomplete: () => void = () => {},
  pageSize = DEFAULT_MUSIC_LIST_PAGE_SIZE
): Promise<MusicListEntryPage> => {
  const vocalIndex = fetchMusicVocalIndex(region, query.spoiler, onIncomplete).catch(() => {
    onIncomplete();
    return null;
  });

  // One cached catalog per region and spoiler setting serves every filter combination.
  const [catalog, vocals] = await Promise.all([
    fetchMusicCatalog(baseUrl, region, query.spoiler, false, [], [], "", query.regionLimited),
    needsVocalFilter(query) ? vocalIndex : Promise.resolve(null)
  ]);
  const result = createClassicMusicListPage(catalog, query, page, pageSize, vocals);

  return { ...result, items: withMusicVocals(result.items, await vocalIndex) };
};
