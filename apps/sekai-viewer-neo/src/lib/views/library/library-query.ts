// The library's categories, sorts and filters, and how they live in the URL
// (`/library?cat=cards&sort=releaseAt&order=desc&rarity=rarity_4…`; no `cat` is All:
// `/library?c=17,20&attr=cute&q=…`). The character page describes its card
// list with the same query.
import {
  cardAttributes,
  cardRarities,
  isCharacterId,
  isUnitCode,
  unitOfCharacter,
  type UnitCode
} from "@platform/sekai-domain";
import {
  extraHref,
  isExtraCategory,
  parseExtraQuery,
  searchableExtraCategories
} from "../extra/extra-query.js";
import { interpretSearch, withoutTerm } from "#lib/search/search-terms.js";

export const libraryCategories = [
  "cards",
  "songs",
  "events",
  "gacha",
  "live",
  "costumes",
  "honors",
  "stamps",
  "comics"
] as const;
export type LibraryCategory = (typeof libraryCategories)[number];

export const isLibraryCategory = (value: unknown): value is LibraryCategory =>
  typeof value === "string" && (libraryCategories as readonly string[]).includes(value);

/** The library's tabs: All (every category at once), then each category. */
export type LibraryTab = "all" | LibraryCategory;

/** The tab an address shows: its `cat`, or All. */
export const parseLibraryTab = (params: URLSearchParams): LibraryTab => {
  const cat = params.get("cat");
  return isLibraryCategory(cat) ? cat : "all";
};

/** Categories the master API can search by name; text typed elsewhere searches All. */
export const searchableCategories: ReadonlySet<LibraryCategory> = new Set([
  "cards",
  "songs",
  "events",
  "live",
  "costumes",
  "stamps"
]);

/** Categories shown as image grids; the rest are lists (tables on desktops). */
export const gridCategories: ReadonlySet<LibraryCategory> = new Set([
  "costumes",
  "stamps",
  "comics"
]);

export type SortOrder = "asc" | "desc";
export type SortOption = {
  /** The master API's `sort_by`. */
  readonly key: string;
  readonly order: SortOrder;
  readonly labelKey: string;
};

const newest = (key: string): SortOption => ({
  key,
  order: "desc",
  labelKey: "library.sort.newest"
});
const oldest = (key: string): SortOption => ({
  key,
  order: "asc",
  labelKey: "library.sort.oldest"
});
const byName = (key: string): SortOption => ({ key, order: "asc", labelKey: "library.sort.name" });
// Songs without a MASTER level (none yet) come last either way.
const levelHigh: SortOption = {
  key: "masterLevel",
  order: "desc",
  labelKey: "library.sort.levelHigh"
};
const levelLow: SortOption = {
  key: "masterLevel",
  order: "asc",
  labelKey: "library.sort.levelLow"
};

/** Each category's sorts; the first is the default. Only what the master API can sort by. */
export const sortOptions: Readonly<Record<LibraryCategory, readonly SortOption[]>> = {
  cards: [newest("releaseAt"), oldest("releaseAt"), byName("prefix")],
  songs: [
    newest("publishedAt"),
    oldest("publishedAt"),
    byName("pronunciation"),
    levelHigh,
    levelLow
  ],
  events: [newest("startAt"), oldest("startAt")],
  gacha: [newest("startAt"), oldest("startAt")],
  live: [newest("startAt"), oldest("startAt"), byName("name")],
  costumes: [newest("publishedAt"), oldest("publishedAt"), byName("name")],
  honors: [],
  stamps: [newest("id"), oldest("id")],
  comics: []
};

export const eventTypes = ["marathon", "cheerful_carnival", "world_bloom"] as const;
export const liveTypes = [
  "normal",
  "cheerful_carnival",
  "solo_virtual_live",
  "streaming",
  "virtual_message",
  "beginner"
] as const;

/** The filters each category offers. */
export const categoryFilters: Readonly<
  Record<
    LibraryCategory,
    readonly ("character" | "attr" | "rarity" | "unit" | "type" | "ongoing")[]
  >
> = {
  cards: ["character", "rarity", "attr", "unit"],
  songs: ["unit"],
  events: ["type", "unit", "attr"],
  gacha: ["ongoing"],
  live: ["type"],
  costumes: ["character"],
  honors: [],
  stamps: ["character"],
  comics: []
};

export type LibraryQuery = {
  readonly cat: LibraryCategory;
  readonly sort: SortOption | null;
  readonly page: number;
  readonly characters: readonly number[];
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly unit: string | null;
  readonly type: string | null;
  readonly ongoing: boolean;
  readonly q: string;
};

/** Character IDs from a `c=17,20` parameter, valid and without repeats. */
export const parseCharacters = (value: string | null): number[] => [
  ...new Set((value ?? "").split(",").map(Number).filter(isCharacterId))
];

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : null;

/** The query a URL describes; anything unknown falls back to the default. */
export const parseLibraryQuery = (
  params: URLSearchParams,
  fallback: LibraryCategory = "cards"
): LibraryQuery => {
  const cat = isLibraryCategory(params.get("cat"))
    ? (params.get("cat") as LibraryCategory)
    : fallback;
  const filters = categoryFilters[cat];
  const options = sortOptions[cat];
  const sort =
    options.find(
      (option) => option.key === params.get("sort") && option.order === params.get("order")
    ) ??
    options.find((option) => option.key === params.get("sort")) ??
    options[0] ??
    null;
  const unit = params.get("unit");
  const types: readonly string[] = cat === "events" ? eventTypes : cat === "live" ? liveTypes : [];
  const page = Number(params.get("page"));
  return {
    cat,
    sort,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    characters: filters.includes("character") ? parseCharacters(params.get("c")) : [],
    attr: filters.includes("attr") ? oneOf(cardAttributes, params.get("attr")) : null,
    rarity: filters.includes("rarity") ? oneOf(cardRarities, params.get("rarity")) : null,
    unit: filters.includes("unit") && isUnitCode(unit) ? unit : null,
    type: filters.includes("type") ? oneOf(types, params.get("type")) : null,
    ongoing: filters.includes("ongoing") && params.get("ongoing") === "1",
    q: searchableCategories.has(cat) ? (params.get("q") ?? "").trim().slice(0, 100) : ""
  };
};

/**
 * All's conditions: characters (several), attribute and text, as the card list's query. A
 * `rarity` from an older address is kept only for the Cards section's "Show more".
 */
export const parseAllQuery = (params: URLSearchParams): LibraryQuery => {
  const cards = new URLSearchParams(params);
  cards.set("cat", "cards");
  cards.delete("unit");
  cards.delete("sort");
  cards.delete("order");
  return { ...parseLibraryQuery(cards), page: 1 };
};

/** The URL parameters of a query, defaults left out. */
export const libraryParams = (query: LibraryQuery): URLSearchParams => {
  const params = new URLSearchParams({ cat: query.cat });
  const defaultSort = sortOptions[query.cat][0];
  if (
    query.sort &&
    (query.sort.key !== defaultSort?.key || query.sort.order !== defaultSort.order)
  ) {
    params.set("sort", query.sort.key);
    params.set("order", query.sort.order);
  }
  if (query.characters.length > 0) params.set("c", query.characters.join(","));
  if (query.rarity) params.set("rarity", query.rarity);
  if (query.attr) params.set("attr", query.attr);
  if (query.unit) params.set("unit", query.unit);
  if (query.type) params.set("type", query.type);
  if (query.ongoing) params.set("ongoing", "1");
  if (query.q) params.set("q", query.q);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
};

/** The JSON endpoint that serves further pages of a query. */
export const moreHref = (query: LibraryQuery, page: number, region: string): string => {
  const params = libraryParams({ ...query, page });
  params.set("region", region);
  return `/library/more?${params.toString()}`;
};

/** The address of a tab with `query`: All keeps only its own conditions and no `cat`. */
export const libraryHref = (tab: LibraryTab, query: LibraryQuery): string => {
  const q = query.q.trim();
  if (tab !== "all") {
    return `/library?${libraryParams({ ...query, cat: tab, q, page: 1 }).toString()}`;
  }
  const params = new URLSearchParams();
  if (query.characters.length > 0) params.set("c", query.characters.join(","));
  if (query.attr) params.set("attr", query.attr);
  if (q) params.set("q", q);
  const search = params.toString();
  return search ? `/library?${search}` : "/library";
};

/**
 * A section of All leads to its category with the conditions the category takes: the text
 * where it can search, the characters (cards: all; costumes and stamps: one), their unit (songs
 * and events: one), the attribute (cards and events: the event's bonus attribute) and rarity
 * (cards).
 */
export const allSectionHref = (cat: LibraryCategory, all: LibraryQuery): string => {
  const filters = categoryFilters[cat];
  const units = [
    ...new Set(
      all.characters.map(unitOfCharacter).filter((unit): unit is UnitCode => unit !== null)
    )
  ];
  const oneCharacter = filters.includes("character") && all.characters.length === 1;
  return libraryHref(cat, {
    ...parseLibraryQuery(new URLSearchParams({ cat })),
    q: searchableCategories.has(cat) ? all.q : "",
    characters: cat === "cards" || oneCharacter ? all.characters : [],
    attr: filters.includes("attr") ? all.attr : null,
    rarity: filters.includes("rarity") ? all.rarity : null,
    unit: cat !== "cards" && filters.includes("unit") && units.length === 1 ? units[0] : null
  });
};

/**
 * Where text typed in a search field leads: a kind of content it names ("miku cards") opens
 * that tab with the text, the tab's own filters kept when it is in view (a tab that cannot
 * search opens only for its name alone, "gacha"); otherwise, on the library, the tab in view
 * with its filters (All for a category the API cannot search); elsewhere, All.
 */
export const librarySearchHref = (q: string, current: URL | null): string => {
  const params = current?.pathname === "/library" ? current.searchParams : new URLSearchParams();
  const cat = params.get("cat");
  const meaning = interpretSearch(q);
  const named = meaning.terms.find((term) => term.kind === "cat");
  if (named?.kind === "cat" && named.cat !== cat) {
    const alone = meaning.parts.length === 1;
    if (isExtraCategory(named.cat) && searchableExtraCategories.has(named.cat)) {
      const next = new URLSearchParams({ cat: named.cat, q: withoutTerm(meaning, named) });
      return extraHref(parseExtraQuery(named.cat, next));
    }
    if (isLibraryCategory(named.cat) && (searchableCategories.has(named.cat) || alone)) {
      const fresh = parseLibraryQuery(new URLSearchParams({ cat: named.cat }));
      return libraryHref(named.cat, { ...fresh, q: alone ? "" : q });
    }
  }
  if (isExtraCategory(cat) && searchableExtraCategories.has(cat)) {
    const next = new URLSearchParams(params);
    next.set("q", q);
    next.delete("page");
    return extraHref(parseExtraQuery(cat, next));
  }
  const tab = parseLibraryTab(params);
  if (tab !== "all" && searchableCategories.has(tab)) {
    return libraryHref(tab, { ...parseLibraryQuery(params), q });
  }
  const conditions = parseAllQuery(tab === "all" ? params : new URLSearchParams());
  return libraryHref("all", { ...conditions, q });
};
