// The gacha list's filters and sort as URL query parameters, shared by the page, the loader and
// the data endpoint.
import { parseUrlFlag } from "./list-display-flags";
import {
  parseDateBound,
  pickIds,
  pickMany,
  pickOne,
  type DateBound,
  type SearchParamsLike
} from "./event-list-query";

export { dateRangeBounds, parseDateBound, type DateBound } from "./event-list-query";

export const GACHA_LIST_SORT_BY = ["id", "startAt", "name"] as const;
export type GachaListSortBy = (typeof GACHA_LIST_SORT_BY)[number];
export type GachaListSortOrder = "asc" | "desc";

/**
 * What kind of gacha it is, from its type and its pick-up cards' supply: the festival, limited,
 * birthday, unit event and collaboration gachas by their pick-ups; beginner and package (gift)
 * gachas by type; other ceiling gachas are permanent, and the remaining one-off and ticket
 * gachas are "other".
 */
export const GACHA_KINDS = [
  "permanent",
  "limited",
  "birthday",
  "colorful_festival",
  "bloom_festival",
  "unit_event",
  "collaboration",
  "beginner",
  "gift",
  "other"
] as const;
export type GachaKind = (typeof GACHA_KINDS)[number];

export type GachaListQuery = {
  sortBy: GachaListSortBy;
  sortOrder: GachaListSortOrder;
  name: string;
  kinds: GachaKind[];
  /** Characters with a pick-up card in the gacha. */
  pickupCharacters: number[];
  startFrom: DateBound;
  startTo: DateBound;
  /** The "ongoing only" filter: gachas open right now. */
  ongoingOnly: boolean;
  spoiler: boolean;
  ongoingFirst: boolean;
};

export const DEFAULT_GACHA_LIST_QUERY: GachaListQuery = {
  sortBy: "startAt",
  sortOrder: "desc",
  name: "",
  kinds: [],
  pickupCharacters: [],
  startFrom: null,
  startTo: null,
  ongoingOnly: false,
  spoiler: false,
  ongoingFirst: true
};

/** The URL parameters of the list state, for the remembered query. */
export const GACHA_LIST_STATE_PARAMS = ["sort_by", "sort_order"] as const;

export const parseGachaListQuery = (params: SearchParamsLike): GachaListQuery => {
  const order = params.get("sort_order");
  return {
    sortBy: pickOne(params.get("sort_by"), GACHA_LIST_SORT_BY, DEFAULT_GACHA_LIST_QUERY.sortBy),
    sortOrder: order === "asc" || order === "desc" ? order : DEFAULT_GACHA_LIST_QUERY.sortOrder,
    name: params.get("name")?.trim() ?? "",
    kinds: pickMany(params, "kind", GACHA_KINDS),
    pickupCharacters: pickIds(params, "pickup_character"),
    startFrom: parseDateBound(params.get("start_from")),
    startTo: parseDateBound(params.get("start_to")),
    ongoingOnly: params.get("ongoing") === "true",
    spoiler: parseUrlFlag(params.get("spoiler"), false),
    ongoingFirst: parseUrlFlag(params.get("ongoing_first"), true)
  };
};

export const toGachaListSearchParams = (query: GachaListQuery, page?: number): URLSearchParams => {
  const params = new URLSearchParams();
  if (page !== undefined && page > 1) params.set("page", String(page));
  if (query.sortBy !== DEFAULT_GACHA_LIST_QUERY.sortBy) params.set("sort_by", query.sortBy);
  if (query.sortOrder !== DEFAULT_GACHA_LIST_QUERY.sortOrder) {
    params.set("sort_order", query.sortOrder);
  }
  if (query.name) params.set("name", query.name);
  for (const kind of query.kinds) params.append("kind", kind);
  for (const id of query.pickupCharacters) params.append("pickup_character", String(id));
  if (query.startFrom) params.set("start_from", query.startFrom);
  if (query.startTo) params.set("start_to", query.startTo);
  if (query.ongoingOnly) params.set("ongoing", "true");
  if (query.spoiler) params.set("spoiler", "true");
  if (!query.ongoingFirst) params.set("ongoing_first", "false");
  return params;
};

export const countGachaListFilters = (query: GachaListQuery): number =>
  [
    query.name !== "",
    query.kinds.length > 0,
    query.pickupCharacters.length > 0,
    query.startFrom !== null || query.startTo !== null,
    query.ongoingOnly
  ].filter(Boolean).length;

/** The filters cleared, the sort and display flags kept. */
export const resetGachaListFilters = (query: GachaListQuery): GachaListQuery => ({
  ...query,
  name: "",
  kinds: [],
  pickupCharacters: [],
  startFrom: null,
  startTo: null,
  ongoingOnly: false
});

export type GachaListEntry = {
  id: number;
  name: string;
  gachaType: string | null;
  assetbundleName: string | null;
  startAt: number | null;
  endAt: number | null;
};
