// Filters, sorts and the "load more" window of the story selector's event list and card level.
// The state lives in the URL query so server rendering and back navigation keep it. Shared by
// the server loader and the filter panel, so it holds no server-only code.

export type SelectorSortOrder = "asc" | "desc";

/** Tiles rendered per "load more" step. */
export const SELECTOR_PAGE_SIZE = 48;
/** The most tiles one request renders, whatever `limit` asks for. */
export const SELECTOR_MAX_LIMIT = 2000;

export const SELECTOR_EVENT_TYPES = ["marathon", "cheerful_carnival", "world_bloom"] as const;
/** Unit order, then the unit-less ("mixed") events. */
export const SELECTOR_EVENT_UNITS = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro",
  "mixed"
] as const;
export const SELECTOR_CARD_RARITIES = [
  "rarity_1",
  "rarity_2",
  "rarity_3",
  "rarity_4",
  "rarity_birthday"
] as const;
export const SELECTOR_CARD_ATTRS = ["cute", "mysterious", "cool", "happy", "pure"] as const;
export const SELECTOR_CARD_SKILLS = [
  "score_up",
  "judgment_up",
  "life_recovery",
  "perfect_score_up",
  "life_score_up"
] as const;

export interface EventSelectorFilter {
  q: string;
  eventTypes: string[];
  units: string[];
  sortBy: "id" | "startAt";
  sortOrder: SelectorSortOrder;
}

export interface CardSelectorFilter {
  q: string;
  rarities: string[];
  attrs: string[];
  skills: string[];
  sortBy: "id" | "releaseAt";
  sortOrder: SelectorSortOrder;
  /** `unreleased=1`. */
  unreleased: boolean;
}

/** Newest event first. */
export const defaultEventFilter = (): EventSelectorFilter => ({
  q: "",
  eventTypes: [],
  units: [],
  sortBy: "id",
  sortOrder: "desc"
});

export const defaultCardFilter = (): CardSelectorFilter => ({
  q: "",
  rarities: [],
  attrs: [],
  skills: [],
  sortBy: "id",
  sortOrder: "asc",
  unreleased: false
});

/** The query keys this module owns; anything else (`region`) passes through untouched. */
export const SELECTOR_FILTER_KEYS = [
  "q",
  "event_type",
  "unit",
  "rarity",
  "attr",
  "skill",
  "sort_by",
  "sort_order",
  "unreleased",
  "limit"
] as const;

const listParam = (params: URLSearchParams, key: string, allowed: readonly string[]): string[] => {
  const values = (params.get(key) ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => allowed.includes(value));
  return [...new Set(values)];
};

const orderParam = (params: URLSearchParams, fallback: SelectorSortOrder): SelectorSortOrder => {
  const value = params.get("sort_order");
  return value === "asc" || value === "desc" ? value : fallback;
};

const queryParam = (params: URLSearchParams): string =>
  (params.get("q") ?? "").trim().slice(0, 100);

export const parseEventFilter = (params: URLSearchParams): EventSelectorFilter => {
  const defaults = defaultEventFilter();
  return {
    q: queryParam(params),
    eventTypes: listParam(params, "event_type", SELECTOR_EVENT_TYPES),
    units: listParam(params, "unit", SELECTOR_EVENT_UNITS),
    sortBy: params.get("sort_by") === "startAt" ? "startAt" : defaults.sortBy,
    sortOrder: orderParam(params, defaults.sortOrder)
  };
};

export const parseCardFilter = (params: URLSearchParams): CardSelectorFilter => {
  const defaults = defaultCardFilter();
  return {
    q: queryParam(params),
    rarities: listParam(params, "rarity", SELECTOR_CARD_RARITIES),
    attrs: listParam(params, "attr", SELECTOR_CARD_ATTRS),
    skills: listParam(params, "skill", SELECTOR_CARD_SKILLS),
    sortBy: params.get("sort_by") === "releaseAt" ? "releaseAt" : defaults.sortBy,
    sortOrder: orderParam(params, defaults.sortOrder),
    unreleased: params.get("unreleased") === "1"
  };
};

/** How many tiles to render: `limit` rounded to whole pages, one page at least. */
export const parseSelectorLimit = (params: URLSearchParams): number => {
  const value = Number(params.get("limit"));
  if (!Number.isFinite(value) || value <= SELECTOR_PAGE_SIZE) return SELECTOR_PAGE_SIZE;
  const pages = Math.ceil(value / SELECTOR_PAGE_SIZE);
  const mostPages = Math.floor(SELECTOR_MAX_LIMIT / SELECTOR_PAGE_SIZE);
  return Math.min(pages, mostPages) * SELECTOR_PAGE_SIZE;
};

/** Filters that narrow the list (search, chips); the sort is not counted. */
export const activeEventFilterCount = (filter: EventSelectorFilter): number =>
  (filter.q ? 1 : 0) + filter.eventTypes.length + filter.units.length;

export const activeCardFilterCount = (filter: CardSelectorFilter): number =>
  (filter.q ? 1 : 0) +
  filter.rarities.length +
  filter.attrs.length +
  filter.skills.length +
  (filter.unreleased ? 1 : 0);

/** The query entries of a filter, defaults left out so the URL stays bare. */
export const eventFilterEntries = (filter: EventSelectorFilter): [string, string][] => {
  const defaults = defaultEventFilter();
  const entries: [string, string][] = [];
  if (filter.q) entries.push(["q", filter.q]);
  if (filter.eventTypes.length) entries.push(["event_type", filter.eventTypes.join(",")]);
  if (filter.units.length) entries.push(["unit", filter.units.join(",")]);
  if (filter.sortBy !== defaults.sortBy) entries.push(["sort_by", filter.sortBy]);
  if (filter.sortOrder !== defaults.sortOrder) entries.push(["sort_order", filter.sortOrder]);
  return entries;
};

export const cardFilterEntries = (filter: CardSelectorFilter): [string, string][] => {
  const defaults = defaultCardFilter();
  const entries: [string, string][] = [];
  if (filter.q) entries.push(["q", filter.q]);
  if (filter.rarities.length) entries.push(["rarity", filter.rarities.join(",")]);
  if (filter.attrs.length) entries.push(["attr", filter.attrs.join(",")]);
  if (filter.skills.length) entries.push(["skill", filter.skills.join(",")]);
  if (filter.sortBy !== defaults.sortBy) entries.push(["sort_by", filter.sortBy]);
  if (filter.sortOrder !== defaults.sortOrder) entries.push(["sort_order", filter.sortOrder]);
  if (filter.unreleased) entries.push(["unreleased", "1"]);
  return entries;
};

/**
 * The query string of a selector page for new filter entries: keys this module does not own
 * (`region`) are kept, the old filter keys and `limit` are replaced. Starts with `?`, or is
 * empty when nothing is left.
 */
export const selectorSearch = (
  current: Iterable<[string, string]>,
  entries: readonly [string, string][],
  limit?: number
): string => {
  const next = new URLSearchParams();
  for (const [key, value] of current) {
    if (!(SELECTOR_FILTER_KEYS as readonly string[]).includes(key)) next.append(key, value);
  }
  for (const [key, value] of entries) next.set(key, value);
  if (limit !== undefined && limit > SELECTOR_PAGE_SIZE) next.set("limit", String(limit));
  const search = next.toString();
  return search ? `?${search}` : "";
};

export const toggleFilterValue = (selected: readonly string[], value: string): string[] =>
  selected.includes(value) ? selected.filter((entry) => entry !== value) : [...selected, value];

export interface FilterableEvent {
  id: number;
  name: string;
  eventType?: string;
  unit?: string;
  startAt?: number;
}

const matchesQuery = (query: string, id: number, name: string): boolean => {
  if (!query) return true;
  const needle = query.toLowerCase().replace(/^#/, "");
  return name.toLowerCase().includes(needle) || String(id) === needle;
};

const eventUnit = (event: FilterableEvent): string =>
  !event.unit || event.unit === "none" ? "mixed" : event.unit;

/** The events that pass the filter, in its order. */
export const applyEventFilter = <T extends FilterableEvent>(
  events: readonly T[],
  filter: EventSelectorFilter
): T[] => {
  const direction = filter.sortOrder === "asc" ? 1 : -1;
  return events
    .filter(
      (event) =>
        matchesQuery(filter.q, event.id, event.name) &&
        (filter.eventTypes.length === 0 || filter.eventTypes.includes(event.eventType ?? "")) &&
        (filter.units.length === 0 || filter.units.includes(eventUnit(event)))
    )
    .sort((a, b) => {
      const key = filter.sortBy === "startAt" ? (a.startAt ?? 0) - (b.startAt ?? 0) : a.id - b.id;
      return (key || a.id - b.id) * direction;
    });
};
