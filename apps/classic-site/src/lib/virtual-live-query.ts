// The URL state of the virtual live list, shared by the loader, the data endpoint and the page
// (no server imports).
import { parseUrlFlag } from "./list-display-flags";

export type VirtualLiveSortBy = "id" | "startAt";
export type VirtualLiveSortOrder = "asc" | "desc";

/** The live types the type filter offers. */
export const VIRTUAL_LIVE_FILTER_TYPES = [
  "normal",
  "beginner",
  "cheerful_carnival",
  "streaming",
  "virtual_message",
  "solo_virtual_live"
] as const;

export type VirtualLiveListQuery = {
  name: string;
  /** Exact ID filter (digits only; empty for none). */
  id: string;
  /** Live type filter; empty for every type. */
  types: string[];
  sortBy: VirtualLiveSortBy;
  sortOrder: VirtualLiveSortOrder;
  spoiler: boolean;
  ongoingFirst: boolean;
};

/** Virtual lives per page and per infinite-scroll step. */
export const VIRTUAL_LIVE_PAGE_SIZE = 12;

/** The query parameters of the list state, for the remembered list query. */
export const VIRTUAL_LIVE_STATE_PARAMS = ["sort_by", "sort_order"] as const;

type Params = { get(name: string): string | null; getAll(name: string): string[] };

const DIGITS = /^\d+$/;

/** Defaults to newest start first. */
export const parseVirtualLiveListQuery = (params: Params): VirtualLiveListQuery => {
  const id = (params.get("id") ?? "").trim();
  return {
    name: (params.get("name") ?? "").trim(),
    id: DIGITS.test(id) ? id : "",
    types: [
      ...new Set(
        params
          .getAll("virtual_live_type")
          .flatMap((value) => value.split(","))
          .filter((value) => (VIRTUAL_LIVE_FILTER_TYPES as readonly string[]).includes(value))
      )
    ],
    sortBy: params.get("sort_by") === "id" ? "id" : "startAt",
    sortOrder: params.get("sort_order") === "asc" ? "asc" : "desc",
    spoiler: parseUrlFlag(params.get("spoiler"), false),
    ongoingFirst: parseUrlFlag(params.get("ongoing_first"), true)
  };
};

export const toVirtualLiveSearchParams = (
  query: VirtualLiveListQuery,
  page?: number
): URLSearchParams => {
  const params = new URLSearchParams();
  if (query.name) params.set("name", query.name);
  if (query.id) params.set("id", query.id);
  for (const type of query.types) params.append("virtual_live_type", type);
  if (query.sortBy !== "startAt") params.set("sort_by", query.sortBy);
  if (query.sortOrder !== "desc") params.set("sort_order", query.sortOrder);
  if (query.spoiler) params.set("spoiler", "true");
  if (!query.ongoingFirst) params.set("ongoing_first", "false");
  if (page !== undefined) params.set("page", String(page));
  return params;
};

/** The number of filters in use (the filter button's badge). */
export const countVirtualLiveFilters = (query: VirtualLiveListQuery): number =>
  [query.name !== "", query.id !== "", query.types.length > 0].filter(Boolean).length;
