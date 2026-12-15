// The URL state of the two title lists, so the server renders the filtered list. Shared by the
// loader, the data endpoint and the page (no server imports).

export type HonorSortBy = "id" | "seq";
export type HonorSortOrder = "asc" | "desc";

/** "Others": every regular title, one tile per title. */
export type HonorListQuery = {
  /** A group's `honorType`; null shows every type ("Not set"). */
  honorType: string | null;
  name: string;
  sortBy: HonorSortBy;
  sortOrder: HonorSortOrder;
  /** "Only show one in each group". */
  groupOnce: boolean;
};

/** "Kizuna": the bonds titles, filtered by the pair's first and second character. */
export type BondsHonorListQuery = {
  character1: number[];
  character2: number[];
  name: string;
  sortBy: HonorSortBy;
  sortOrder: HonorSortOrder;
  groupOnce: boolean;
};

/** The `honor_type` value that selects the Kizuna list (the drawer's Titles > Kizuna). */
export const BONDS_HONOR_TYPE = "bonds";

/** Titles per page and per infinite-scroll step. */
export const HONOR_LIST_PAGE_SIZE = 24;

type Params = { get(name: string): string | null };

const text = (params: Params, key: string): string => params.get(key)?.trim() ?? "";

const parseIds = (value: string): number[] => {
  const ids = new Set<number>();
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (trimmed === "" || !/^\d+$/.test(trimmed)) continue;
    const id = Number(trimmed);
    if (Number.isSafeInteger(id) && id > 0) ids.add(id);
  }
  return [...ids].sort((left, right) => left - right);
};

const parseSortBy = (value: string): HonorSortBy => (value === "seq" ? "seq" : "id");
const parseSortOrder = (value: string): HonorSortOrder => (value === "desc" ? "desc" : "asc");

export const isBondsHonorList = (params: Params): boolean =>
  text(params, "honor_type") === BONDS_HONOR_TYPE;

export const parseHonorListQuery = (params: Params): HonorListQuery => {
  const honorType = text(params, "honor_type");
  return {
    honorType: honorType && honorType !== BONDS_HONOR_TYPE ? honorType : null,
    name: text(params, "name"),
    sortBy: parseSortBy(text(params, "sort_by")),
    sortOrder: parseSortOrder(text(params, "sort_order")),
    groupOnce: text(params, "group_once") === "1"
  };
};

export const parseBondsHonorListQuery = (params: Params): BondsHonorListQuery => ({
  character1: parseIds(text(params, "chara1")),
  character2: parseIds(text(params, "chara2")),
  name: text(params, "name"),
  sortBy: parseSortBy(text(params, "sort_by")),
  sortOrder: parseSortOrder(text(params, "sort_order")),
  groupOnce: text(params, "group_once") === "1"
});

const setCommon = (
  params: URLSearchParams,
  query: { name: string; sortBy: HonorSortBy; sortOrder: HonorSortOrder; groupOnce: boolean },
  page?: number
): void => {
  if (query.name) params.set("name", query.name);
  if (query.sortBy !== "id") params.set("sort_by", query.sortBy);
  if (query.sortOrder !== "asc") params.set("sort_order", query.sortOrder);
  if (query.groupOnce) params.set("group_once", "1");
  if (page !== undefined) params.set("page", String(page));
};

export const toHonorSearchParams = (query: HonorListQuery, page?: number): URLSearchParams => {
  const params = new URLSearchParams();
  if (query.honorType) params.set("honor_type", query.honorType);
  setCommon(params, query, page);
  return params;
};

export const toBondsHonorSearchParams = (
  query: BondsHonorListQuery,
  page?: number
): URLSearchParams => {
  const params = new URLSearchParams();
  params.set("honor_type", BONDS_HONOR_TYPE);
  if (query.character1.length > 0) params.set("chara1", query.character1.join(","));
  if (query.character2.length > 0) params.set("chara2", query.character2.join(","));
  setCommon(params, query, page);
  return params;
};

/** Filters set on the "Others" list (the filter button's dot). */
export const countHonorFilters = (query: HonorListQuery): number =>
  [query.honorType !== null, query.name !== "", query.groupOnce].filter(Boolean).length;

export const countBondsHonorFilters = (query: BondsHonorListQuery): number =>
  [
    query.character1.length > 0,
    query.character2.length > 0,
    query.name !== "",
    query.groupOnce
  ].filter(Boolean).length;
