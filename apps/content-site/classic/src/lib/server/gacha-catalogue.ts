// The gacha list of a region, filtered, sorted and paged here. The master API list has no
// pick-ups, so the kind and pick-up character filters read them from the raw `gachas` table.
import { getGachasByRegionList } from "@platform/sekai-master-api-sdk";
import type { MysekaiPagination } from "#lib/domain/mysekai.js";
import { dateRangeBounds } from "#classic/gacha-list-query.js";
import type { GachaKind, GachaListEntry, GachaListQuery } from "#classic/gacha-list-query.js";
import { getMasterApiV1BaseUrl } from "#lib/server/catalogue-data.js";

import { loadCardIndex, type IndexedCard } from "./gacha-card-index";
import { getRawMasterTableUrl, isRawMasterRegion } from "./master-db-raw";
import { fetchRemainingPages, readTotalPages } from "./paged-requests";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export const GACHA_LIST_PAGE_SIZE = 24;
const API_PAGE_SIZE = 100;
const MAX_API_PAGES = 100;
const LIST_TTL_MS = 10 * 60 * 1000;
const PICKUP_TTL_MS = 60 * 60 * 1000;
const PICKUP_FAILURE_TTL_MS = 60 * 1000;
const PICKUP_TIMEOUT_MS = 60_000;
/** English-server gachas show only from the server's launch on. */
const EN_RELEASE_AT = 1638914400000;

export type GachaListPage = { items: GachaListEntry[]; pagination: MysekaiPagination };

type Row = Record<string, unknown>;
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

const toEntry = (row: Row): GachaListEntry | null => {
  const id = num(row.id);
  const name = str(row.name);
  if (id === null || name === null) return null;
  return {
    id,
    name,
    gachaType: str(row.gachaType),
    assetbundleName: str(row.assetbundleName),
    startAt: num(row.startAt),
    endAt: num(row.endAt)
  };
};

const fetchListPage = async (baseUrl: string, region: string, spoiler: boolean, page: number) => {
  const response = await getGachasByRegionList({
    baseUrl: getMasterApiV1BaseUrl(baseUrl),
    path: { region },
    query: { page, page_size: API_PAGE_SIZE, spoiler, sort_by: "id", sort_order: "asc" }
  });
  if (response.error || !response.data) throw new Error("Failed to load gachas.");
  return response.data;
};

const fetchAllGachas = async (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<GachaListEntry[]> => {
  const first = await fetchListPage(baseUrl, region, spoiler, 1);
  const rest = await fetchRemainingPages(
    readTotalPages(first.pagination?.total_pages) ?? 1,
    MAX_API_PAGES,
    (page) => fetchListPage(baseUrl, region, spoiler, page)
  );
  return [first, ...rest]
    .flatMap((page) => (page.items ?? []) as Row[])
    .map(toEntry)
    .filter((entry): entry is GachaListEntry => entry !== null);
};

// Served stale while it refreshes in the background, so no list view waits on a refetch
// once the region has loaded.
const listCache = createSwrCache<GachaListEntry[]>({
  freshMs: LIST_TTL_MS,
  staleMs: 6 * 60 * 60 * 1000,
  maxEntries: 16
});

/** The region's gachas as the master API lists them with the visitor's spoiler setting. */
export const loadGachaList = (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<GachaListEntry[]> =>
  listCache.get(`${region}:${spoiler}`, () => fetchAllGachas(baseUrl, region, spoiler));

export type GachaPickupIndex = Map<number, { gachaType: string | null; pickupCardIds: number[] }>;

// The raw table is large (every gacha's whole card pool); the reviver drops the pools and
// texts while parsing so only the pick-ups stay in memory.
const DROPPED_KEYS = new Set([
  "gachaDetails",
  "gachaInformation",
  "gachaCardRarityRates",
  "gachaBehaviors",
  "gachaPickupCostumes"
]);

export const parsePickupIndex = (text: string): GachaPickupIndex => {
  const rows = JSON.parse(text, (key, value: unknown) =>
    DROPPED_KEYS.has(key) ? undefined : value
  ) as unknown;
  const index: GachaPickupIndex = new Map();
  if (!Array.isArray(rows)) return index;
  for (const row of rows as Row[]) {
    const id = num(row?.id);
    if (id === null) continue;
    const pickups = Array.isArray(row.gachaPickups) ? (row.gachaPickups as Row[]) : [];
    index.set(id, {
      gachaType: str(row.gachaType),
      pickupCardIds: pickups.map((pickup) => num(pickup?.cardId)).filter((v) => v !== null)
    });
  }
  return index;
};

const pickupCache = createSwrCache<GachaPickupIndex | null>({
  freshMs: PICKUP_TTL_MS,
  staleMs: 23 * PICKUP_TTL_MS,
  failureMs: PICKUP_FAILURE_TTL_MS,
  maxEntries: 8,
  isFailure: (index) => index === null
});

/**
 * Pick-ups of every gacha, or null when the raw table is out of reach (fresh an hour, then
 * refreshed in the background; a failed refresh keeps the last index).
 */
export const loadGachaPickupIndex = (region: string): Promise<GachaPickupIndex | null> => {
  if (!isRawMasterRegion(region)) return Promise.resolve(null);
  return pickupCache.get(region, async (): Promise<GachaPickupIndex | null> => {
    try {
      const response = await fetch(getRawMasterTableUrl(region, "gachas"), {
        signal: AbortSignal.timeout(PICKUP_TIMEOUT_MS)
      });
      if (!response.ok) return null;
      return parsePickupIndex(await response.text());
    } catch {
      return null;
    }
  });
};

/** The gacha's kind (see GACHA_KINDS) from its type and its pick-ups' supply types. */
export const getGachaKind = (
  gachaType: string | null,
  supplyTypes: readonly string[]
): GachaKind => {
  if (gachaType === "beginner") return "beginner";
  if (gachaType === "gift") return "gift";
  const has = (type: string): boolean => supplyTypes.includes(type);
  if (has("bloom_festival_limited")) return "bloom_festival";
  if (has("colorful_festival_limited")) return "colorful_festival";
  if (has("collaboration_limited")) return "collaboration";
  if (has("unit_event_limited")) return "unit_event";
  if (has("birthday")) return "birthday";
  if (has("term_limited")) return "limited";
  return gachaType === "ceil" ? "permanent" : "other";
};

export type GachaFacts = { kind: GachaKind; pickupCharacters: number[] };

export const buildGachaFacts = (
  index: GachaPickupIndex,
  cards: ReadonlyMap<number, IndexedCard>
): Map<number, GachaFacts> => {
  const facts = new Map<number, GachaFacts>();
  for (const [id, entry] of index) {
    const pickupCards = entry.pickupCardIds
      .map((cardId) => cards.get(cardId))
      .filter((card): card is IndexedCard => card !== undefined);
    facts.set(id, {
      kind: getGachaKind(
        entry.gachaType,
        pickupCards.flatMap((card) => (card.supplyType ? [card.supplyType] : []))
      ),
      pickupCharacters: [...new Set(pickupCards.map((card) => card.characterId))]
    });
  }
  return facts;
};

const compareText = new Intl.Collator(["ja", "en"], { numeric: true, sensitivity: "base" }).compare;

// Open right now, permanent gachas included (the Colorful Pass and beginner gachas): the tiles
// mark those "Ongoing" too.
const isOngoing = (gacha: GachaListEntry, now: number): boolean =>
  gacha.startAt !== null && gacha.startAt <= now && gacha.endAt !== null && gacha.endAt > now;

export const filterAndSortGachas = (
  gachas: readonly GachaListEntry[],
  query: GachaListQuery,
  options: { region: string; facts: Map<number, GachaFacts> | null; now?: number }
): GachaListEntry[] => {
  const now = options.now ?? Date.now();
  const name = query.name.toLowerCase();
  const range = dateRangeBounds(query.startFrom, query.startTo);
  const filtered = gachas.filter((gacha) => {
    if (options.region === "en" && (gacha.endAt ?? 0) <= EN_RELEASE_AT) return false;
    if (!query.spoiler && (gacha.startAt ?? 0) > now) return false;
    if (name && !gacha.name.toLowerCase().includes(name)) return false;
    if (query.ongoingOnly && !isOngoing(gacha, now)) return false;
    if (range.from !== null && (gacha.startAt ?? 0) < range.from) return false;
    if (range.to !== null && (gacha.startAt ?? 0) > range.to) return false;
    if (query.kinds.length > 0 || query.pickupCharacters.length > 0) {
      const facts = options.facts?.get(gacha.id);
      if (!facts) return false;
      if (query.kinds.length > 0 && !query.kinds.includes(facts.kind)) return false;
      if (
        query.pickupCharacters.length > 0 &&
        !facts.pickupCharacters.some((id) => query.pickupCharacters.includes(id))
      ) {
        return false;
      }
    }
    return true;
  });
  const direction = query.sortOrder === "asc" ? 1 : -1;
  const sorted = [...filtered].sort((a, b) => {
    let order = a.id - b.id;
    if (query.sortBy === "name") order = compareText(a.name, b.name);
    else if (query.sortBy === "startAt") order = (a.startAt ?? 0) - (b.startAt ?? 0);
    // Ties keep the ascending id order in both directions, as on the card and music lists.
    return order * direction || a.id - b.id;
  });
  if (!query.ongoingFirst) return sorted;
  const ongoing = sorted.filter((gacha) => isOngoing(gacha, now));
  return ongoing.length > 0
    ? [...ongoing, ...sorted.filter((gacha) => !isOngoing(gacha, now))]
    : sorted;
};

/** One page of an already filtered and sorted list. */
export const pageOf = <T, R>(
  all: readonly T[],
  page: number,
  pageSize: number,
  map: (item: T) => R
): { items: R[]; pagination: MysekaiPagination } => {
  const start = (page - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize).map(map),
    pagination: { page, pageSize, total: all.length, hasNext: start + pageSize < all.length }
  };
};

export const fetchGachaListPage = async (
  baseUrl: string,
  region: string,
  query: GachaListQuery,
  page = 1
): Promise<GachaListPage> => {
  const needsFacts = query.kinds.length > 0 || query.pickupCharacters.length > 0;
  const [gachas, facts] = await Promise.all([
    loadGachaList(baseUrl, region, query.spoiler),
    needsFacts
      ? // Only the pick-up cards' characters are read from the cards, never shown.
        Promise.all([loadGachaPickupIndex(region), loadCardIndex(baseUrl, region, true)]).then(
          ([index, cards]) => {
            if (!index) throw new Error("Gacha pick-ups are not available.");
            return buildGachaFacts(index, cards);
          }
        )
      : Promise.resolve(null)
  ]);
  return pageOf(
    filterAndSortGachas(gachas, query, { region, facts }),
    page,
    GACHA_LIST_PAGE_SIZE,
    (gacha) => gacha
  );
};
