// The whole virtual live list of a region, kept for ten minutes, for the classic list page.
// The paged API cannot put the ongoing lives first across pages, so every page is read through
// Reborn's parser and filtered, sorted and paged here.
import { getVirtualLivesByRegionList } from "@platform/sekai-master-api-sdk";
import type { VirtualLiveListItem, VirtualLiveStatus } from "#content/lib/domain/virtual-live.js";
import type { PagedResult } from "#content/lib/paged-list.svelte.js";
import { parseVirtualLiveListPage } from "#content/lib/server/virtual-live-list.js";
import { toTimestampMs } from "#content/lib/time/date-time.js";
import type { VirtualLiveListQuery } from "#classic/virtual-live-query.js";

const CACHE_TTL_MS = 10 * 60 * 1000;
const API_PAGE_SIZE = 100;
const MAX_PAGES = 30;

const cache = new Map<string, { expiresAt: number; value: Promise<VirtualLiveListItem[]> }>();

const loadAll = async (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<VirtualLiveListItem[]> => {
  const items: VirtualLiveListItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await getVirtualLivesByRegionList({
      baseUrl,
      path: { region },
      query: { page, page_size: API_PAGE_SIZE, spoiler, sort_by: "id", sort_order: "asc" }
    });
    if (response.error) throw new Error("Failed to load virtual lives.");
    const result = parseVirtualLiveListPage(response.data, page, API_PAGE_SIZE);
    items.push(...result.items);
    if (!result.pagination.hasNext || result.items.length === 0) return items;
  }
  throw new Error(`Virtual lives exceeded ${MAX_PAGES} pages.`);
};

/**
 * The region's virtual lives as the master API lists them with the visitor's spoiler setting
 * (`spoiler` defaults to on, and `queryVirtualLives` still hides lives that have not started).
 */
export const fetchVirtualLiveCatalogue = (
  baseUrl: string,
  region: string,
  spoiler = true
): Promise<VirtualLiveListItem[]> => {
  const key = `${baseUrl}:${region}:${spoiler}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) return hit.value;
  const value = loadAll(baseUrl, region, spoiler);
  cache.set(key, { expiresAt: now + CACHE_TTL_MS, value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
};

const statusAt = (item: VirtualLiveListItem, now: number): VirtualLiveStatus => {
  const start = toTimestampMs(item.startAt);
  const end = toTimestampMs(item.endAt);
  if (start !== null && now < start) return "upcoming";
  if (end !== null && now > end) return "ended";
  return "ongoing";
};

const sortKey = (item: VirtualLiveListItem, sortBy: VirtualLiveListQuery["sortBy"]): number =>
  sortBy === "id" ? Number(item.id) : (toTimestampMs(item.startAt) ?? 0);

/** One page of the list for the query, with each live's status as of now. */
export const queryVirtualLives = (
  all: readonly VirtualLiveListItem[],
  query: VirtualLiveListQuery,
  page: number,
  pageSize: number,
  now = Date.now()
): PagedResult<VirtualLiveListItem> => {
  const name = query.name.toLowerCase();
  const direction = query.sortOrder === "asc" ? 1 : -1;
  const filtered = all
    .map((item) => ({ ...item, status: statusAt(item, now) }))
    .filter((item) => query.spoiler || (toTimestampMs(item.startAt) ?? 0) <= now)
    .filter((item) => !name || (item.name ?? "").toLowerCase().includes(name))
    .filter((item) => !query.id || String(item.id) === query.id)
    .filter(
      (item) =>
        query.types.length === 0 ||
        (item.virtualLiveType !== null && query.types.includes(item.virtualLiveType))
    )
    .sort(
      (left, right) =>
        (sortKey(left, query.sortBy) - sortKey(right, query.sortBy)) * direction ||
        // Ties keep the ascending id order in both directions, as on the card and music lists.
        Number(left.id) - Number(right.id)
    );
  const ordered = query.ongoingFirst
    ? [
        ...filtered.filter((item) => item.status === "ongoing"),
        ...filtered.filter((item) => item.status !== "ongoing")
      ]
    : filtered;
  const start = (page - 1) * pageSize;
  return {
    items: ordered.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: ordered.length,
      hasNext: start + pageSize < ordered.length
    }
  };
};
