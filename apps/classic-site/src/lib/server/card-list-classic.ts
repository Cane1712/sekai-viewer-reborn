// The classic card list also sorts by rarity, power and title and searches the title, which
// `#content/lib/server/card-list.js` does not, so it builds its own API query.
import {
  getCardsByRegionList,
  type GetCardsByRegionListData
} from "@platform/sekai-master-api-sdk";
import {
  CARD_LIST_BACKEND_PAGE_SIZE,
  DEFAULT_CARD_LIST_PAGE_SIZE,
  parseCardListPage,
  type CardListItem,
  type CardListPage
} from "#content/lib/server/card-list.js";
import {
  cardRarityRank,
  type CardListQueryState,
  type CardListSortBy,
  type CardListSortOrder
} from "#classic/card-list-query.js";
import { fetchCardRawExtras } from "./card-raw";
import { fetchRemainingPages, readTotalPages } from "./paged-requests";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

/**
 * Sort keys the master API sorts by itself. Release time, rarity and power are sorted here:
 * the API breaks release-time ties by the id as text (1, 10, 100, 101, ..., 2), and many cards
 * share a release time (every launch-day card), so its order cannot be paged as is.
 */
const API_SORT_KEYS = new Set<CardListSortBy>(["id", "prefix"]);
/** TW, KR and CN sort by the archive date, the date those servers released a card. */
const ARCHIVE_DATE_REGIONS = new Set(["tw", "kr", "cn"]);

type ApiQuery = NonNullable<GetCardsByRegionListData["query"]>;

const toApiQuery = (query: CardListQueryState, page: number, pageSize: number): ApiQuery => {
  // The sorts done here read the whole list in id order.
  const sortBy = API_SORT_KEYS.has(query.sortBy) ? query.sortBy : "id";
  const api: ApiQuery = {
    page,
    page_size: pageSize,
    spoiler: query.spoiler,
    sort_by: sortBy,
    sort_order: query.sortOrder
  };
  if (query.name.length > 0) api.name = query.name;
  // The unit icons choose their characters; the unit itself only filters an old link that names
  // a unit without characters.
  if (query.character.length > 0) api.character = query.character.join(",");
  else if (query.unit.length > 0) api.unit = query.unit.join(",");
  if (query.skill.length > 0) api.skill = query.skill.join(",");
  if (query.type.length > 0) api.type = query.type.join(",");
  if (query.attr.length > 0) api.attr = query.attr.join(",");
  if (query.rarity.length > 0) api.rarity = query.rarity.join(",");
  if (query.supportUnit.length > 0) api.supportUnit = query.supportUnit.join(",");
  if (query.has3dmvCutIn) api.has3dmvCutIn = true;
  return api;
};

const fetchApiPage = async (
  baseUrl: string,
  region: string,
  query: CardListQueryState,
  page: number,
  pageSize: number
): Promise<CardListPage> => {
  const response = await getCardsByRegionList({
    baseUrl,
    path: { region },
    query: toApiQuery(query, page, pageSize)
  });
  if (response.error || !response.data) throw new Error("Failed to load cards.");
  return parseCardListPage(response.data, page, pageSize);
};

// The whole filtered list for the sorts done here (the default release order among them):
// fresh five minutes, then served while it refreshes in the background for up to an hour.
const sortedCache = createSwrCache<CardListItem[]>({
  freshMs: 5 * 60 * 1000,
  staleMs: 60 * 60 * 1000,
  maxEntries: 24
});
// Pages the API sorts (id and title order): a minute fresh, then refreshed behind the visitor.
const apiPageCache = createSwrCache<CardListPage>({
  freshMs: 60 * 1000,
  staleMs: 10 * 60 * 1000,
  maxEntries: 64
});

/** Far above the card count of any region in the API's largest pages. */
const MAX_CARD_LIST_PAGES = 50;

/** Every card matching the filters, through the API's largest pages. */
const fetchAllMatching = async (
  baseUrl: string,
  region: string,
  query: CardListQueryState
): Promise<CardListItem[]> => {
  const first = await fetchApiPage(baseUrl, region, query, 1, CARD_LIST_BACKEND_PAGE_SIZE);
  const totalPages =
    readTotalPages(first.pagination.totalPages) ??
    (first.pagination.total !== null
      ? Math.ceil(first.pagination.total / CARD_LIST_BACKEND_PAGE_SIZE)
      : 1);
  const rest = await fetchRemainingPages(totalPages, MAX_CARD_LIST_PAGES, (page) =>
    fetchApiPage(baseUrl, region, query, page, CARD_LIST_BACKEND_PAGE_SIZE)
  );
  return [first, ...rest].flatMap((page) => page.items);
};

/** A release time as epoch milliseconds; a missing one counts as 0. */
const toEpochMs = (value: string | number | null): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value === null || value.trim() === "") return 0;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Sorts by release time (the archive date in TW, KR and CN), by rarity (birthday cards rank 0)
 * or by power at max level (from the raw `cards` table). Ties keep the ascending id order in
 * both directions.
 */
export const sortCardListItems = (
  items: readonly CardListItem[],
  sortBy: CardListSortBy,
  sortOrder: CardListSortOrder,
  powerOf: (id: number) => number = () => 0,
  region = "jp"
): CardListItem[] => {
  const releaseKey = ARCHIVE_DATE_REGIONS.has(region) ? "archivePublishedAt" : "releaseAt";
  const key = (item: CardListItem): number => {
    if (sortBy === "rarity") return cardRarityRank(item.rarityType);
    if (sortBy === "power") return powerOf(Number(item.id));
    if (sortBy === "releaseAt") return toEpochMs(item[releaseKey]);
    return Number(item.id);
  };
  const direction = sortOrder === "asc" ? 1 : -1;
  return [...items].sort(
    (left, right) => direction * (key(left) - key(right)) || Number(left.id) - Number(right.id)
  );
};

/**
 * One page of the classic card list. Id and title order are paged by the API; release time,
 * rarity and power need the whole filtered list, which is read once and kept for a few minutes
 * so further pages (and the other direction) are cheap. `onIncomplete` is called when the power
 * sort could not read the powers and fell back to the id order.
 */
export const fetchClassicCardListPage = async (
  baseUrl: string,
  region: string,
  query: CardListQueryState,
  page = 1,
  onIncomplete: () => void = () => {},
  pageSize = DEFAULT_CARD_LIST_PAGE_SIZE
): Promise<CardListPage> => {
  if (API_SORT_KEYS.has(query.sortBy)) {
    return apiPageCache.get(JSON.stringify([baseUrl, region, query, page, pageSize]), () =>
      fetchApiPage(baseUrl, region, query, page, pageSize)
    );
  }

  // Both directions share one cached list.
  const key = JSON.stringify([baseUrl, region, { ...query, sortOrder: null }]);
  const [all, extras] = await Promise.all([
    sortedCache.get(key, () => fetchAllMatching(baseUrl, region, query)),
    query.sortBy === "power" ? fetchCardRawExtras(region) : Promise.resolve(null)
  ]);
  if (query.sortBy === "power" && extras === null) onIncomplete();
  const sorted = sortCardListItems(
    all,
    query.sortBy,
    query.sortOrder,
    (id) => extras?.get(id)?.power ?? 0,
    region
  );
  const offset = (page - 1) * pageSize;
  return {
    items: sorted.slice(offset, offset + pageSize),
    pagination: {
      page,
      pageSize,
      hasNext: offset + pageSize < sorted.length,
      total: sorted.length,
      totalPages: Math.max(1, Math.ceil(sorted.length / pageSize))
    }
  };
};
