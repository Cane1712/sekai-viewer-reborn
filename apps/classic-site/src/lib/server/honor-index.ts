// Every title of a region, cached for an hour, for the title pages and title missions, which
// filter the whole list and serve it a page at a time.
import {
  getBondsHonorsByRegionList,
  getHonorGroupsByRegionList
} from "@platform/sekai-master-api-sdk";
import type { BondsHonor, Honor } from "#content/lib/domain/honor.js";
import type { PagedResult } from "#content/lib/paged-list.svelte.js";
import {
  HONOR_LIST_PAGE_SIZE,
  type BondsHonorListQuery,
  type HonorListQuery,
  type HonorSortBy,
  type HonorSortOrder
} from "#classic/honor-query.js";
import {
  getCatalogueHasNext,
  getItems,
  getMasterApiV1BaseUrl,
  getNumber,
  getObject,
  parseCataloguePaginationMetadata
} from "#content/lib/server/catalogue-data.js";
import { parseBondsHonor, parseHonorGroupList } from "#content/lib/server/honor-list.js";

const CACHE_TTL_MS = 60 * 60 * 1000;
// The honor endpoints cap a page at 24 items; the rest of the pages load in parallel once the
// first one reports how many there are.
const LOOKUP_PAGE_SIZE = 24;
const MAX_LOOKUP_PAGES = 100;

type CacheEntry<T> = { expiresAt: number; value: Promise<T> };
const cache = new Map<string, CacheEntry<unknown>>();

/** One cached value per key for an hour; a failure is forgotten so the next request retries. */
export const cachedValue = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const now = Date.now();
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) return hit.value;
  const value = load();
  cache.set(key, { expiresAt: now + CACHE_TTL_MS, value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
};

/** Test hook. */
export const clearHonorIndexCache = (): void => cache.clear();

type PageResponse = { data?: unknown; error?: unknown };

const readPage = (label: string, response: PageResponse): unknown[] => {
  if (response.error || !response.data) throw new Error(`Failed to load ${label}.`);
  const items = getItems(response.data);
  if (items === null) throw new TypeError(`${label} returned invalid items.`);
  return items;
};

const fetchAllPages = async (
  label: string,
  fetchPage: (page: number) => Promise<PageResponse>
): Promise<unknown[]> => {
  const first = await fetchPage(1);
  const items = readPage(label, first);
  const metadata = parseCataloguePaginationMetadata(first.data, "Honor");
  if (!getCatalogueHasNext(metadata, 1, LOOKUP_PAGE_SIZE, items.length, "Honor")) return items;
  const pageCount =
    metadata.totalPages ??
    (metadata.total === null ? null : Math.ceil(metadata.total / LOOKUP_PAGE_SIZE));
  if (pageCount === null) {
    // Without a count, follow the pages one by one.
    for (let page = 2; page <= MAX_LOOKUP_PAGES; page += 1) {
      const response = await fetchPage(page);
      const pageItems = readPage(label, response);
      items.push(...pageItems);
      const next = parseCataloguePaginationMetadata(response.data, "Honor");
      if (!getCatalogueHasNext(next, page, LOOKUP_PAGE_SIZE, pageItems.length, "Honor")) {
        return items;
      }
    }
    throw new Error(`${label} exceeded ${MAX_LOOKUP_PAGES} pages.`);
  }
  if (pageCount > MAX_LOOKUP_PAGES) throw new Error(`${label} exceeded ${MAX_LOOKUP_PAGES} pages.`);
  const rest = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) =>
      fetchPage(index + 2).then((response) => readPage(label, response))
    )
  );
  return [...items, ...rest.flat()];
};

export type HonorIndex = {
  /** Every regular title in ID order, each with its group. */
  honors: Honor[];
  byId: Map<number, Honor>;
  /** The groups' title types in first-seen order (the honor type chips). */
  honorTypes: string[];
};

export const fetchHonorIndex = (baseUrl: string, region: string): Promise<HonorIndex> =>
  cachedValue(`honors:${baseUrl}:${region}`, async () => {
    const groups = parseHonorGroupList({
      items: await fetchAllPages("honor groups", (page) =>
        getHonorGroupsByRegionList({
          baseUrl: getMasterApiV1BaseUrl(baseUrl),
          path: { region },
          query: { page, page_size: LOOKUP_PAGE_SIZE, sort_by: "id", sort_order: "asc" }
        })
      )
    });
    const honors = groups
      .flatMap((group) => group.honors)
      .sort((left, right) => left.id - right.id);
    const honorTypes = [
      ...new Set(groups.flatMap((group) => (group.honorType ? [group.honorType] : [])))
    ];
    return { honors, byId: new Map(honors.map((honor) => [honor.id, honor])), honorTypes };
  });

/** A Kizuna title with the order key the list sorts by. */
export type IndexedBondsHonor = { honor: BondsHonor; seq: number };

export const fetchBondsHonorIndex = (
  baseUrl: string,
  region: string
): Promise<IndexedBondsHonor[]> =>
  cachedValue(`bonds-honors:${baseUrl}:${region}`, async () => {
    const items = await fetchAllPages("bonds honors", (page) =>
      getBondsHonorsByRegionList({
        baseUrl: getMasterApiV1BaseUrl(baseUrl),
        path: { region },
        query: { page, page_size: LOOKUP_PAGE_SIZE, sort_by: "id", sort_order: "asc" }
      })
    );
    return items.flatMap((item) => {
      const honor = parseBondsHonor(item);
      if (!honor) return [];
      return [{ honor, seq: getNumber(getObject(item)?.seq) ?? honor.id }];
    });
  });

const compare = (left: number, right: number, order: HonorSortOrder): number =>
  order === "asc" ? left - right : right - left;

const sortKey = (sortBy: HonorSortBy, id: number, seq: number | null): number =>
  sortBy === "seq" ? (seq ?? id) : id;

const toPage = <T>(items: T[], page: number, pageSize: number): PagedResult<T> => {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: items.length,
      hasNext: start + pageSize < items.length
    }
  };
};

const matchesName = (name: string | null, search: string): boolean =>
  search === "" || (name ?? "").toLowerCase().includes(search.toLowerCase());

/** One page of "Others" for the query. */
export const queryHonors = (
  index: HonorIndex,
  query: HonorListQuery,
  page: number,
  pageSize = HONOR_LIST_PAGE_SIZE
): PagedResult<Honor> => {
  let result = index.honors.filter(
    (honor) =>
      (query.honorType === null || honor.group?.honorType === query.honorType) &&
      matchesName(honor.name, query.name)
  );
  if (query.groupOnce) {
    const seen = new Set<number | null>();
    result = result.filter((honor) => {
      if (seen.has(honor.groupId)) return false;
      seen.add(honor.groupId);
      return true;
    });
  }
  result = [...result].sort((left, right) =>
    compare(
      sortKey(query.sortBy, left.id, left.seq),
      sortKey(query.sortBy, right.id, right.seq),
      query.sortOrder
    )
  );
  return toPage(result, page, pageSize);
};

/** One page of "Kizuna" for the query. */
export const queryBondsHonors = (
  index: IndexedBondsHonor[],
  query: BondsHonorListQuery,
  page: number,
  pageSize = HONOR_LIST_PAGE_SIZE
): PagedResult<BondsHonor> => {
  let result = index.filter(({ honor }) => {
    const first = honor.units[0]?.gameCharacterId ?? null;
    const second = honor.units[1]?.gameCharacterId ?? null;
    return (
      (query.character1.length === 0 || (first !== null && query.character1.includes(first))) &&
      (query.character2.length === 0 || (second !== null && query.character2.includes(second))) &&
      matchesName(honor.name, query.name)
    );
  });
  if (query.groupOnce) {
    const seen = new Set<number>();
    result = result.filter(({ honor }) => {
      if (seen.has(honor.bondsGroupId)) return false;
      seen.add(honor.bondsGroupId);
      return true;
    });
  }
  result = [...result].sort((left, right) =>
    compare(
      sortKey(query.sortBy, left.honor.id, left.seq),
      sortKey(query.sortBy, right.honor.id, right.seq),
      query.sortOrder
    )
  );
  return toPage(
    result.map(({ honor }) => honor),
    page,
    pageSize
  );
};
