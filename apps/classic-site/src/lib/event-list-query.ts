// The event list's filters and sort as URL query parameters, shared by the page, the loader and
// the data endpoint so server render, numbered pages and infinite scroll read the same query.

import { parseUrlFlag } from "#classic/list-display-flags.js";

export const EVENT_TYPES = ["marathon", "cheerful_carnival", "world_bloom"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Which unit the unit filter compares: the event's, its story's, or its story's main unit. */
export const EVENT_UNIT_TYPES = ["event", "eventStory", "eventStoryMain"] as const;
export type EventUnitType = (typeof EVENT_UNIT_TYPES)[number];

export const INCL_EXCL = ["both", "incl", "excl"] as const;
export type InclExcl = (typeof INCL_EXCL)[number];

/** Unit profile order; `piapro` is the Virtual Singer unit. */
export const EVENT_FILTER_UNITS = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro"
] as const;

/** The support units a Virtual Singer bonus can come with. */
export const EVENT_SUPPORT_UNITS = [
  "theme_park",
  "street",
  "idol",
  "school_refusal",
  "light_sound"
] as const;

export const EVENT_ATTRIBUTES = ["cute", "mysterious", "cool", "happy", "pure"] as const;

export const LIST_SORT_BY = ["id", "startAt", "name"] as const;
export type ListSortBy = (typeof LIST_SORT_BY)[number];
export type ListSortOrder = "asc" | "desc";

/** A start-date range bound: `YYYY-MM-DD`, read as a UTC day. */
export type DateBound = string | null;

export type EventListQuery = {
  sortBy: ListSortBy;
  sortOrder: ListSortOrder;
  name: string;
  eventTypes: EventType[];
  /** Start date from (inclusive) and to (inclusive), each optional. */
  startFrom: DateBound;
  startTo: DateBound;
  unitType: EventUnitType | null;
  units: string[];
  keyStory: InclExcl;
  eventMusic: InclExcl;
  bonusAttrs: string[];
  bonusCharacters: number[];
  supportUnits: string[];
  /** The "show spoiler content" setting (default off). */
  spoiler: boolean;
  /** The "ongoing first" setting (default on). */
  ongoingFirst: boolean;
};

export const DEFAULT_EVENT_LIST_QUERY: EventListQuery = {
  sortBy: "startAt",
  sortOrder: "desc",
  name: "",
  eventTypes: [],
  startFrom: null,
  startTo: null,
  unitType: null,
  units: [],
  keyStory: "both",
  eventMusic: "both",
  bonusAttrs: [],
  bonusCharacters: [],
  supportUnits: [],
  spoiler: false,
  ongoingFirst: true
};

export type SearchParamsLike = {
  get(name: string): string | null;
  getAll(name: string): string[];
};

const isDigits = (value: string): boolean => {
  if (value.length === 0) return false;
  for (const character of value) {
    if (character < "0" || character > "9") return false;
  }
  return true;
};

/** A `YYYY-MM-DD` date that exists, or null. */
export const parseDateBound = (value: string | null): DateBound => {
  const text = value?.trim() ?? "";
  if (text.length !== 10 || text[4] !== "-" || text[7] !== "-") return null;
  const [year, month, day] = [text.slice(0, 4), text.slice(5, 7), text.slice(8, 10)];
  if (!isDigits(year) || !isDigits(month) || !isDigits(day)) return null;
  const time = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const date = new Date(time);
  return date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
    ? text
    : null;
};

/** The first and last millisecond of a start-date range; either end may be open. */
export const dateRangeBounds = (
  from: DateBound,
  to: DateBound
): { from: number | null; to: number | null } => ({
  from: from ? Date.parse(`${from}T00:00:00Z`) : null,
  to: to ? Date.parse(`${to}T00:00:00Z`) + 86_400_000 - 1 : null
});

export const pickOne = <T extends string>(
  value: string | null,
  options: readonly T[],
  fallback: T
): T => options.find((option) => option === value) ?? fallback;

/** Values of a repeated (or comma separated) parameter that are in `options`, deduplicated. */
export const pickMany = <T extends string>(
  params: SearchParamsLike,
  key: string,
  options: readonly T[]
): T[] => {
  const values = params.getAll(key).flatMap((value) => value.split(","));
  const result: T[] = [];
  for (const value of values) {
    const match = options.find((option) => option === value.trim());
    if (match && !result.includes(match)) result.push(match);
  }
  return result;
};

/** Positive integer ids of a repeated (or comma separated) parameter, deduplicated. */
export const pickIds = (params: SearchParamsLike, key: string): number[] => {
  const result: number[] = [];
  for (const value of params.getAll(key).flatMap((entry) => entry.split(","))) {
    const text = value.trim();
    if (!isDigits(text)) continue;
    const id = Number(text);
    if (Number.isSafeInteger(id) && id > 0 && !result.includes(id)) result.push(id);
  }
  return result;
};

export const parseEventListQuery = (params: SearchParamsLike): EventListQuery => {
  const sortBy = pickOne(params.get("sort_by"), LIST_SORT_BY, DEFAULT_EVENT_LIST_QUERY.sortBy);
  return {
    sortBy,
    sortOrder:
      params.get("sort_order") === "asc"
        ? "asc"
        : params.get("sort_order") === "desc"
          ? "desc"
          : DEFAULT_EVENT_LIST_QUERY.sortOrder,
    name: params.get("name")?.trim() ?? "",
    eventTypes: pickMany(params, "event_type", EVENT_TYPES),
    startFrom: parseDateBound(params.get("start_from")),
    startTo: parseDateBound(params.get("start_to")),
    unitType: EVENT_UNIT_TYPES.find((type) => type === params.get("unit_type")) ?? null,
    units: pickMany(params, "unit", EVENT_FILTER_UNITS),
    keyStory: pickOne(params.get("key_story"), INCL_EXCL, "both"),
    eventMusic: pickOne(params.get("event_music"), INCL_EXCL, "both"),
    bonusAttrs: pickMany(params, "bonus_attr", EVENT_ATTRIBUTES),
    bonusCharacters: pickIds(params, "bonus_character"),
    supportUnits: pickMany(params, "support_unit", EVENT_SUPPORT_UNITS),
    spoiler: parseUrlFlag(params.get("spoiler"), false),
    ongoingFirst: parseUrlFlag(params.get("ongoing_first"), true)
  };
};

/** The list URL's query for an event list query, without defaults. */
export const toEventListSearchParams = (query: EventListQuery, page?: number): URLSearchParams => {
  const params = new URLSearchParams();
  if (page !== undefined && page > 1) params.set("page", String(page));
  if (query.sortBy !== DEFAULT_EVENT_LIST_QUERY.sortBy) params.set("sort_by", query.sortBy);
  if (query.sortOrder !== DEFAULT_EVENT_LIST_QUERY.sortOrder) {
    params.set("sort_order", query.sortOrder);
  }
  if (query.name) params.set("name", query.name);
  for (const type of query.eventTypes) params.append("event_type", type);
  if (query.startFrom) params.set("start_from", query.startFrom);
  if (query.startTo) params.set("start_to", query.startTo);
  if (query.unitType) params.set("unit_type", query.unitType);
  for (const unit of query.units) params.append("unit", unit);
  if (query.keyStory !== "both") params.set("key_story", query.keyStory);
  if (query.eventMusic !== "both") params.set("event_music", query.eventMusic);
  for (const attr of query.bonusAttrs) params.append("bonus_attr", attr);
  for (const id of query.bonusCharacters) params.append("bonus_character", String(id));
  for (const unit of query.supportUnits) params.append("support_unit", unit);
  if (query.spoiler) params.set("spoiler", "true");
  if (!query.ongoingFirst) params.set("ongoing_first", "false");
  return params;
};

/** How many filters (not sort, not display settings) are set, for the filter button's badge. */
export const countEventListFilters = (query: EventListQuery): number =>
  [
    query.name !== "",
    query.eventTypes.length > 0,
    query.startFrom !== null || query.startTo !== null,
    query.unitType !== null,
    query.units.length > 0,
    query.keyStory !== "both",
    query.eventMusic !== "both",
    query.bonusAttrs.length > 0,
    query.bonusCharacters.length > 0,
    query.supportUnits.length > 0
  ].filter(Boolean).length;

/** One row of the event list, as the data endpoint returns it. */
export type EventListEntry = {
  id: number;
  name: string;
  eventType: string | null;
  unit: string | null;
  assetbundleName: string | null;
  startAt: number | null;
  aggregateAt: number | null;
  closedAt: number | null;
};

/** Whether an event runs now: started and not yet aggregated. */
export const isEventOngoing = (
  event: Pick<EventListEntry, "startAt" | "aggregateAt">,
  now: number
): boolean => event.startAt !== null && event.startAt <= now && (event.aggregateAt ?? 0) > now;
