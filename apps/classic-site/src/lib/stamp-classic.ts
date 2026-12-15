// The stamp list's URL state: `#content/lib/domain/stamp.js` with one difference. The newest stamps
// come first, so a URL without `sort_order` means descending and only "asc" is written.
import {
  parseStampListQuery,
  toStampSearchParams,
  type StampListQuery
} from "#content/lib/domain/stamp.js";

export const parseClassicStampListQuery = (searchParams: URLSearchParams): StampListQuery => ({
  ...parseStampListQuery(searchParams),
  sortOrder: searchParams.get("sort_order") === "asc" ? "asc" : "desc"
});

export const toClassicStampSearchParams = (
  query: StampListQuery,
  page?: number
): URLSearchParams => {
  const params = toStampSearchParams(query, page);
  if (query.sortOrder === "asc") params.set("sort_order", "asc");
  else params.delete("sort_order");
  return params;
};

/** The URL parameters of the list state the page remembers. */
export const STAMP_LIST_STATE_PARAMS = ["sort_order", "character", "second"] as const;

/** How many filters are set (the filter button's dot). */
export const countStampListFilters = (query: StampListQuery): number =>
  [
    query.characterId,
    query.secondCharacterId,
    query.category,
    query.source,
    query.name || null
  ].filter((value) => value !== null).length;
