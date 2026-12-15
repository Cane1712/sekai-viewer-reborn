// The card list's filters and sort as URL query parameters; browser-safe, so the page, the
// loader and the `/data` endpoint share it.

export const CARD_LIST_SORT_KEYS = ["id", "rarity", "releaseAt", "power", "prefix"] as const;
export type CardListSortBy = (typeof CARD_LIST_SORT_KEYS)[number];
export type CardListSortOrder = "asc" | "desc";

/** The rarity chips: one to four stars and the birthday card. */
export const CARD_LIST_RARITIES = [
  "rarity_1",
  "rarity_2",
  "rarity_3",
  "rarity_4",
  "rarity_birthday"
] as const;

/** The skill chips (`filter.skill.*`). */
export const CARD_LIST_SKILLS = [
  "score_up",
  "judgment_up",
  "life_recovery",
  "perfect_score_up",
  "life_score_up"
] as const;

/** The support unit row, shown once a Virtual Singer is chosen. */
export const CARD_LIST_SUPPORT_UNITS = [
  "none",
  "theme_park",
  "street",
  "idol",
  "school_refusal",
  "light_sound"
] as const;

export const CARD_LIST_SUPPLY_TYPES = [
  "normal",
  "birthday",
  "term_limited",
  "colorful_festival_limited",
  "bloom_festival_limited",
  "unit_event_limited",
  "collaboration_limited"
] as const;

export type CardListQueryState = {
  sortBy: CardListSortBy;
  sortOrder: CardListSortOrder;
  /** The "Title" search: a substring of the card prefix. */
  name: string;
  /** Units whose icon is selected; choosing one selects its characters (presentation only). */
  unit: string[];
  character: string[];
  skill: string[];
  /** Card supply types (the "Type" chips). */
  type: string[];
  attr: string[];
  rarity: string[];
  supportUnit: string[];
  has3dmvCutIn: boolean;
  spoiler: boolean;
};

export const DEFAULT_CARD_LIST_QUERY_STATE: Readonly<CardListQueryState> = Object.freeze({
  sortBy: "releaseAt",
  sortOrder: "desc",
  name: "",
  unit: [],
  character: [],
  skill: [],
  type: [],
  attr: [],
  rarity: [],
  supportUnit: [],
  has3dmvCutIn: false,
  spoiler: false
});

export const getDefaultCardListQueryState = (): CardListQueryState => ({
  ...DEFAULT_CARD_LIST_QUERY_STATE,
  unit: [],
  character: [],
  skill: [],
  type: [],
  attr: [],
  rarity: [],
  supportUnit: []
});

type ParamsLike = Pick<URLSearchParams, "get" | "getAll">;

const parseSortBy = (value: string | null): CardListSortBy =>
  (CARD_LIST_SORT_KEYS as readonly string[]).includes(value ?? "")
    ? (value as CardListSortBy)
    : "releaseAt";

const parseMultiValueParam = (searchParams: ParamsLike, key: string): string[] => {
  const values = searchParams
    .getAll(key)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return [...new Set(values)];
};

export const parseCardListQueryState = (searchParams: ParamsLike): CardListQueryState => ({
  sortBy: parseSortBy(searchParams.get("sort_by")),
  sortOrder: searchParams.get("sort_order") === "asc" ? "asc" : "desc",
  name: searchParams.get("name")?.trim() ?? "",
  unit: parseMultiValueParam(searchParams, "unit"),
  character: parseMultiValueParam(searchParams, "character"),
  skill: parseMultiValueParam(searchParams, "skill"),
  type: parseMultiValueParam(searchParams, "type"),
  attr: parseMultiValueParam(searchParams, "attr"),
  rarity: parseMultiValueParam(searchParams, "rarity"),
  supportUnit: parseMultiValueParam(searchParams, "support_unit"),
  has3dmvCutIn: searchParams.get("has_3dmv_cut_in") === "true",
  spoiler: searchParams.get("spoiler") === "true"
});

/** The query parameters of a list state; defaults are left out. `page` is added when above 1. */
export const toCardListSearchParams = (query: CardListQueryState, page = 1): URLSearchParams => {
  const params = new URLSearchParams();
  if (query.sortBy !== DEFAULT_CARD_LIST_QUERY_STATE.sortBy) params.set("sort_by", query.sortBy);
  if (query.sortOrder !== DEFAULT_CARD_LIST_QUERY_STATE.sortOrder) {
    params.set("sort_order", query.sortOrder);
  }
  if (query.name) params.set("name", query.name);
  for (const value of query.unit) params.append("unit", value);
  for (const value of query.character) params.append("character", value);
  for (const value of query.attr) params.append("attr", value);
  for (const value of query.supportUnit) params.append("support_unit", value);
  for (const value of query.skill) params.append("skill", value);
  for (const value of query.rarity) params.append("rarity", value);
  for (const value of query.type) params.append("type", value);
  if (query.has3dmvCutIn) params.set("has_3dmv_cut_in", "true");
  if (query.spoiler) params.set("spoiler", "true");
  if (page > 1) params.set("page", String(page));
  return params;
};

/** How many filters are active (sort and spoiler do not count), for the badge dot. */
export const countCardListFilters = (query: CardListQueryState): number =>
  [
    query.name.length > 0,
    query.unit.length > 0,
    query.character.length > 0,
    query.skill.length > 0,
    query.type.length > 0,
    query.attr.length > 0,
    query.rarity.length > 0,
    query.supportUnit.length > 0,
    query.has3dmvCutIn
  ].filter(Boolean).length;

export const hasCardListFilters = (query: CardListQueryState): boolean =>
  countCardListFilters(query) > 0;

/** The filters cleared, sort and spoiler kept (Reset). */
export const resetCardListFilters = (query: CardListQueryState): CardListQueryState => ({
  ...getDefaultCardListQueryState(),
  sortBy: query.sortBy,
  sortOrder: query.sortOrder,
  spoiler: query.spoiler
});

/** Parameters that describe the list (so a URL without any of them is a "bare" list URL). */
export const CARD_LIST_STATE_PARAMS = [
  "view",
  "sort_by",
  "sort_order",
  "name",
  "unit",
  "character",
  "attr",
  "support_unit",
  "skill",
  "rarity",
  "type",
  "has_3dmv_cut_in"
] as const;

/** Rarity numbers for sorting; birthday counts as 0. */
export const cardRarityRank = (rarityType: string | null | undefined): number => {
  switch (rarityType) {
    case "rarity_1":
      return 1;
    case "rarity_2":
      return 2;
    case "rarity_3":
      return 3;
    case "rarity_4":
      return 4;
    default:
      return 0;
  }
};
