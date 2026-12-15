// The fixture list also filters by talking characters and blueprint and assembly flags, which the
// master API cannot express, so it is filtered over `#classic/server/mysekai-fixture-index`.
import type {
  MysekaiFixture,
  MysekaiFixtureTag,
  MysekaiPagination
} from "#content/lib/domain/mysekai.js";

export const mysekaiFixtureSortKeys = ["id", "name"] as const;
export type MysekaiFixtureSortKey = (typeof mysekaiFixtureSortKeys)[number];

/**
 * The fixture list's filters and order: title search, main and sub genre, tags, the characters
 * who talk at the fixture, and the sketch, convert, assembled and disassembled states (null:
 * either). The default order is ID, descending.
 */
export type ClassicFixtureListQuery = {
  name: string;
  mainGenreId: number | null;
  subGenreId: number | null;
  /** Every tag is required. The panel picks one per group; older links may carry several. */
  tagIds: number[];
  /** Game character IDs (1 to 26); a fixture matches when any of them talks at it. */
  characterIds: number[];
  sketch: boolean | null;
  convert: boolean | null;
  assembled: boolean | null;
  disassembled: boolean | null;
  sortBy: MysekaiFixtureSortKey;
  sortOrder: "asc" | "desc";
};

/** A material a fixture's blueprint costs, with what the list needs to draw its icon. */
export type MysekaiFixtureMaterialCost = {
  materialId: number;
  quantity: number;
  name: string | null;
  iconAssetbundleName: string | null;
};

/** A fixture list entry: the API's list item plus its blueprint's material costs. */
export type MysekaiFixtureListEntry = MysekaiFixture & {
  materialCosts: MysekaiFixtureMaterialCost[];
};

export type ClassicFixtureListPage = {
  items: MysekaiFixtureListEntry[];
  pagination: MysekaiPagination;
};

/** One character talk that plays at a fixture; `characterUnitIds` are game character unit IDs. */
export type MysekaiFixtureTalk = {
  id: number;
  characterUnitIds: number[];
};

const parsePositiveId = (value: string | null): number | null => {
  const normalized = value?.trim() ?? "";
  if (!/^\d+$/.test(normalized)) return null;
  const id = Number(normalized);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** Positive IDs from comma-separated values, in first-seen order without repeats. */
const parseIdList = (values: readonly (string | null)[]): number[] => {
  const ids: number[] = [];
  for (const value of values) {
    for (const part of (value ?? "").split(",")) {
      const id = parsePositiveId(part);
      if (id !== null && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
};

const parseFlag = (value: string | null): boolean | null =>
  value === "true" ? true : value === "false" ? false : null;

export const DEFAULT_CLASSIC_FIXTURE_LIST_QUERY: ClassicFixtureListQuery = {
  name: "",
  mainGenreId: null,
  subGenreId: null,
  tagIds: [],
  characterIds: [],
  sketch: null,
  convert: null,
  assembled: null,
  disassembled: null,
  sortBy: "id",
  sortOrder: "desc"
};

export const parseClassicFixtureListQuery = (
  searchParams: URLSearchParams
): ClassicFixtureListQuery => {
  const sortBy = searchParams.get("sort_by");
  return {
    name: searchParams.get("name")?.trim() ?? "",
    mainGenreId: parsePositiveId(searchParams.get("main_genre_id")),
    // A sub genre is kept without a main genre.
    subGenreId: parsePositiveId(searchParams.get("sub_genre_id")),
    // `series`, `unit` and `character` are the Reborn skin's tag filters; its links keep working.
    tagIds: parseIdList([
      searchParams.get("tag"),
      searchParams.get("series"),
      searchParams.get("unit"),
      searchParams.get("character")
    ]),
    characterIds: parseIdList([searchParams.get("chara")]),
    sketch: parseFlag(searchParams.get("sketch")),
    convert: parseFlag(searchParams.get("convert")),
    assembled: parseFlag(searchParams.get("assembled")),
    disassembled: parseFlag(searchParams.get("disassembled")),
    sortBy: mysekaiFixtureSortKeys.find((key) => key === sortBy) ?? "id",
    sortOrder: searchParams.get("sort_order") === "asc" ? "asc" : "desc"
  };
};

export const toClassicFixtureSearchParams = (
  query: ClassicFixtureListQuery,
  page?: number
): URLSearchParams => {
  const params = new URLSearchParams();
  if (page !== undefined) params.set("page", String(page));
  if (query.name) params.set("name", query.name);
  if (query.mainGenreId !== null) params.set("main_genre_id", String(query.mainGenreId));
  if (query.subGenreId !== null) params.set("sub_genre_id", String(query.subGenreId));
  if (query.tagIds.length > 0) params.set("tag", query.tagIds.join(","));
  if (query.characterIds.length > 0) params.set("chara", query.characterIds.join(","));
  for (const key of ["sketch", "convert", "assembled", "disassembled"] as const) {
    if (query[key] !== null) params.set(key, String(query[key]));
  }
  if (query.sortBy !== "id") params.set("sort_by", query.sortBy);
  if (query.sortOrder !== "desc") params.set("sort_order", query.sortOrder);
  return params;
};

/** A tag picker of the filter panel: series, unit, or every other tag (`null`). */
export type FixtureTagGroup = "series" | "unit" | null;

const isInGroup = (tagType: string | undefined, group: FixtureTagGroup): boolean =>
  group === null ? tagType !== "series" && tagType !== "unit" : tagType === group;

/** The selected tag of one group, or null. A fixture must carry every tag in `tagIds`. */
export const getSelectedFixtureTag = (
  tagIds: readonly number[],
  tags: readonly MysekaiFixtureTag[],
  group: FixtureTagGroup
): number | null => {
  const typeOf = new Map(tags.map((tag) => [tag.id, tag.mysekaiFixtureTagType]));
  return tagIds.find((id) => isInGroup(typeOf.get(id), group)) ?? null;
};

/**
 * `tagIds` with the group's selection replaced by `tagId` (null removes it). The other groups'
 * tags stay, so series, unit and tag combine.
 */
export const setSelectedFixtureTag = (
  tagIds: readonly number[],
  tags: readonly MysekaiFixtureTag[],
  group: FixtureTagGroup,
  tagId: number | null
): number[] => {
  const typeOf = new Map(tags.map((tag) => [tag.id, tag.mysekaiFixtureTagType]));
  const kept = tagIds.filter((id) => !isInGroup(typeOf.get(id), group));
  return tagId === null ? kept : [...kept, tagId];
};

/** How many filters of the panel are set (search included), for the filter button's badge. */
export const countClassicFixtureFilters = (query: ClassicFixtureListQuery): number =>
  [
    query.name !== "",
    query.mainGenreId !== null,
    query.subGenreId !== null,
    query.tagIds.length > 0,
    query.characterIds.length > 0,
    query.sketch !== null,
    query.convert !== null,
    query.assembled !== null,
    query.disassembled !== null
  ].filter(Boolean).length;

/**
 * The game character of a game character unit: the Virtual Singers' unit variants (27 to 56, five
 * per singer) fold onto the singer (21 to 26); every other ID is the character itself.
 */
export const getGameCharacterOfUnit = (characterUnitId: number): number =>
  characterUnitId > 26 && characterUnitId < 57
    ? Math.floor((characterUnitId - 27) / 5) + 21
    : characterUnitId;
