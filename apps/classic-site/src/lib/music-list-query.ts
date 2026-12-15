// The music list's filters and sort as URL query parameters. Browser-safe: the page, the loader
// and the data endpoints all parse the same parameters, so the server render, infinite scroll and
// numbered pages agree.
import { musicTagByUnitCode } from "#content/lib/domain/unit-profile.js";
import { parseUrlFlag } from "./list-display-flags";

export const MUSIC_TAGS = [
  "all",
  "vocaloid",
  "theme_park",
  "street",
  "idol",
  "school_refusal",
  "light_music_club",
  "other"
] as const;

/** The "MV Type" filter values (the song's categories). */
export const MUSIC_MV_TYPES = ["mv", "mv_2d", "original", "image"] as const;

export const MUSIC_DIFFICULTIES = ["easy", "normal", "hard", "expert", "master", "append"] as const;
export type MusicDifficultyName = (typeof MUSIC_DIFFICULTIES)[number];

export const MUSIC_LIST_SORT_KEYS = ["id", "publishedAt", "title", ...MUSIC_DIFFICULTIES] as const;
/** `id`, `publishedAt`, `title`, or a difficulty: the level of that difficulty. */
export type MusicListSortBy = (typeof MUSIC_LIST_SORT_KEYS)[number];
export type MusicListSortOrder = "asc" | "desc";

/** The lowest and highest play level the level filter offers. */
export const MUSIC_LEVEL_MIN = 1;
export const MUSIC_LEVEL_MAX = 40;

export type MusicListQueryState = {
  sortBy: MusicListSortBy;
  sortOrder: MusicListSortOrder;
  name: string;
  /** MV types; a song must have every one. */
  categories: string[];
  composer: string;
  arranger: string;
  lyricist: string;
  /** Game character ids; one vocal of the song must hold every one (with `outsideCharacter`). */
  vocalCharacter: string[];
  /** Outside character ids (virtual singers outside the 26 characters). */
  outsideCharacter: string[];
  /** Song tags; a song must carry one of them. */
  tags: string[];
  /** Older links: only songs with an Append chart. Kept for `?hasAppend=true`. */
  hasAppend: boolean;
  /** Only songs this region has and JP does not. */
  regionLimited: boolean;
  /** Older links: a level condition (`30`, `>=30`, `26-30`) over any difficulty. */
  level: string;
  /** The difficulty the level range applies to; empty for any difficulty. */
  difficulty: MusicDifficultyName | "";
  levelMin: number | null;
  levelMax: number | null;
  /** Release date range, `YYYY-MM-DD` (UTC days, both ends included), or empty. */
  releasedFrom: string;
  releasedTo: string;
  spoiler: boolean;
};

const isSortKey = (value: string | null): value is MusicListSortBy =>
  value !== null && (MUSIC_LIST_SORT_KEYS as readonly string[]).includes(value);

export const isMusicDifficulty = (value: string | null | undefined): value is MusicDifficultyName =>
  typeof value === "string" && (MUSIC_DIFFICULTIES as readonly string[]).includes(value);

const unique = (values: string[]): string[] => [...new Set(values)];

const readList = (searchParams: URLSearchParams, key: string): string[] =>
  unique(
    searchParams
      .getAll(key)
      .flatMap((value) => value.split(","))
      .map((value) => value.trim())
      .filter(Boolean)
  );

const readLevel = (value: string | null): number | null => {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return null;
  const level = Number(trimmed);
  return Number.isInteger(level) && level >= MUSIC_LEVEL_MIN && level <= MUSIC_LEVEL_MAX
    ? level
    : null;
};

const isDigits = (value: string): boolean =>
  value.length > 0 && [...value].every((char) => char >= "0" && char <= "9");

/** A `YYYY-MM-DD` date that exists, or "". */
export const normalizeDateParam = (value: string | null | undefined): string => {
  const trimmed = value?.trim() ?? "";
  const parts = trimmed.split("-");
  if (parts.length !== 3) return "";
  const [year, month, day] = parts;
  if (year.length !== 4 || month.length !== 2 || day.length !== 2) return "";
  if (!isDigits(year) || !isDigits(month) || !isDigits(day)) return "";
  const time = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const date = new Date(time);
  return date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
    ? trimmed
    : "";
};

/** The first millisecond of a `YYYY-MM-DD` day (UTC), or null. */
export const dateParamStart = (value: string): number | null => {
  const normalized = normalizeDateParam(value);
  if (!normalized) return null;
  const [year, month, day] = normalized.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
};

/** The first millisecond after a `YYYY-MM-DD` day (UTC), or null. */
export const dateParamEnd = (value: string): number | null => {
  const start = dateParamStart(value);
  return start === null ? null : start + 24 * 60 * 60 * 1000;
};

/**
 * The list's filters and sort from the URL. `region` drops the region-exclusive filter on JP,
 * which never holds a region-exclusive song.
 */
export const parseMusicListQueryState = (
  searchParams: URLSearchParams,
  region?: string
): MusicListQueryState => {
  const legacyUnitTags = readList(searchParams, "vocal_unit").map((value) =>
    Object.hasOwn(musicTagByUnitCode, value) ? musicTagByUnitCode[value] : value
  );
  const tags = unique([...readList(searchParams, "music_tag"), ...legacyUnitTags]);
  const difficultyValues = readList(searchParams, "difficulty");
  const hasAppend =
    searchParams.get("hasAppend") === "true" ||
    searchParams.get("has_append") === "true" ||
    difficultyValues.includes("append");
  const difficulty = difficultyValues.find(isMusicDifficulty) ?? (hasAppend ? "append" : "");
  let levelMin = readLevel(searchParams.get("level_min"));
  let levelMax = readLevel(searchParams.get("level_max"));
  if (levelMin !== null && levelMax !== null && levelMin > levelMax) {
    [levelMin, levelMax] = [levelMax, levelMin];
  }
  const sortBy = searchParams.get("sort_by");

  return {
    sortBy: isSortKey(sortBy) ? sortBy : "publishedAt",
    sortOrder: searchParams.get("sort_order") === "asc" ? "asc" : "desc",
    name: searchParams.get("name")?.trim() ?? "",
    categories: readList(searchParams, "category"),
    composer: searchParams.get("composer")?.trim() ?? "",
    arranger: searchParams.get("arranger")?.trim() ?? "",
    lyricist: searchParams.get("lyricist")?.trim() ?? "",
    vocalCharacter: readList(searchParams, "vocal_character"),
    outsideCharacter: readList(searchParams, "outside_character"),
    tags: tags.includes("all") ? [] : tags,
    hasAppend,
    regionLimited: region !== "jp" && searchParams.get("regionLimited") === "true",
    level: (searchParams.get("playLevel") ?? searchParams.get("level"))?.trim() ?? "",
    difficulty,
    levelMin,
    levelMax,
    releasedFrom: normalizeDateParam(searchParams.get("released_from")),
    releasedTo: normalizeDateParam(searchParams.get("released_to")),
    spoiler: parseUrlFlag(searchParams.get("spoiler"), false)
  };
};

export const DEFAULT_MUSIC_LIST_QUERY: MusicListQueryState = parseMusicListQueryState(
  new URLSearchParams()
);

/** The query as URL parameters (defaults left out), with `page` when above 1. */
export const toMusicListSearchParams = (query: MusicListQueryState, page = 1): URLSearchParams => {
  const params = new URLSearchParams();
  if (query.sortBy !== "publishedAt") params.set("sort_by", query.sortBy);
  if (query.sortOrder !== "desc") params.set("sort_order", query.sortOrder);
  if (query.name) params.set("name", query.name);
  for (const tag of query.tags) params.append("music_tag", tag);
  for (const category of query.categories) params.append("category", category);
  for (const id of query.vocalCharacter) params.append("vocal_character", id);
  for (const id of query.outsideCharacter) params.append("outside_character", id);
  if (query.composer) params.set("composer", query.composer);
  if (query.arranger) params.set("arranger", query.arranger);
  if (query.lyricist) params.set("lyricist", query.lyricist);
  if (query.difficulty) params.set("difficulty", query.difficulty);
  if (query.levelMin !== null) params.set("level_min", String(query.levelMin));
  if (query.levelMax !== null) params.set("level_max", String(query.levelMax));
  if (query.level) params.set("level", query.level);
  if (query.releasedFrom) params.set("released_from", query.releasedFrom);
  if (query.releasedTo) params.set("released_to", query.releasedTo);
  if (query.regionLimited) params.set("regionLimited", "true");
  if (query.spoiler) params.set("spoiler", "true");
  if (page > 1) params.set("page", String(page));
  return params;
};

/** How many filters are set (the filter button's dot and the Reset button). */
export const countMusicListFilters = (query: MusicListQueryState): number =>
  [
    query.tags.length > 0,
    query.categories.length > 0,
    query.vocalCharacter.length > 0 || query.outsideCharacter.length > 0,
    query.composer !== "",
    query.arranger !== "",
    query.lyricist !== "",
    query.name !== "",
    query.difficulty !== "" || query.levelMin !== null || query.levelMax !== null,
    query.level !== "",
    query.releasedFrom !== "" || query.releasedTo !== "",
    query.regionLimited
  ].filter(Boolean).length;

export const hasMusicListFilters = (query: MusicListQueryState): boolean =>
  countMusicListFilters(query) > 0 || query.hasAppend;

/** Reset: every filter cleared and the default sort; the spoiler setting stays. */
export const clearMusicListFilters = (query: MusicListQueryState): MusicListQueryState => ({
  ...DEFAULT_MUSIC_LIST_QUERY,
  spoiler: query.spoiler
});

/** The unit whose mini logo stands for a song tag in the tag filter, or null for a chip. */
export const musicTagLogoUnit = (tag: string): string | null => {
  switch (tag) {
    case "vocaloid":
      return "piapro";
    case "light_music_club":
      return "light_sound";
    case "idol":
    case "street":
    case "theme_park":
    case "school_refusal":
      return tag;
    default:
      return null;
  }
};
