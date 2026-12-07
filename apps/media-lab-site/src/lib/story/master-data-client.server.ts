import { SEKAI_MASTER_API_BASE_URL } from "$app/env/private";
import {
  getActionSetsByRegionList,
  getCardEpisodesByRegionList,
  getCardsByRegionById,
  getAreasByRegionList,
  getCardsByRegionList,
  getCharacter2DsByRegionList,
  getCharacterProfilesByRegionList,
  getEventStoriesByRegionList,
  getEventsByRegionList,
  getGameCharactersByRegionList,
  getMobCharactersByRegionList,
  getSpecialStoriesByRegionList,
  getSubGameCharactersByRegionList,
  getUnitProfilesByRegionList,
  getUnitStoriesByRegionList,
  getUnitStoryEpisodeGroupsByRegionList
} from "@platform/sekai-master-api-sdk";
import type { StoryRouteRegion } from "#lib/live2d/story-route.js";
import type {
  StoryActionSet,
  StoryArea,
  StoryCardEpisode,
  StoryCardSummary,
  StoryCharacterProfile,
  StoryEvent,
  StoryEventStory,
  StoryGameCharacter,
  StoryMasterCollections,
  StorySpecialStory,
  StoryUnitEpisodeGroup,
  StoryUnitProfile,
  StoryUnitStory
} from "./story-identity";

/**
 * Server-side client for story master data served by sekai-master-api.
 * Collections are read through the paginated public list endpoints, parsed
 * defensively, and cached in memory with a bounded TTL — the story feature
 * only needs a handful of small collections.
 */

/** Story master data collections, by logical name. */
export type StoryCollectionName =
  | "unitStories"
  | "unitProfiles"
  | "unitStoryEpisodeGroups"
  | "eventStories"
  | "events"
  | "characterProfiles"
  | "cardEpisodes"
  | "cards"
  | "areas"
  | "actionSets"
  | "specialStories"
  | "character2ds"
  | "gameCharacters"
  | "mobCharacters"
  | "subGameCharacters";

const DEFAULT_TTL_MS = 30 * 60 * 1000;
/** Region data that has not synced yet is re-checked soon, not after 30 minutes. */
const UNSYNCED_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 64;
const PAGE_SIZE = 100;
const MAX_PAGES = 100;

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  /** The region reported its master data for this collection as not synced. */
  unsynced: boolean;
}

const cache = new Map<string, CacheEntry>();

export interface StoryMasterDataClientOptions {
  fetch?: typeof fetch;
  /** sekai-master-api origin including the `/api/v1` prefix. */
  baseUrl?: string;
  ttlMs?: number;
  now?: () => number;
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asString = (value: unknown): string => (typeof value === "string" ? value : "");
const asNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;
const asOptionalString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;
const asOptionalNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** Parsers keep only the fields the story feature consumes. */
const collectionParsers: Record<StoryCollectionName, (raw: unknown[]) => unknown> = {
  unitStories: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const unitStory: StoryUnitStory = {
        unit: asString(r.unit),
        seq: asNumber(r.seq),
        chapters: asArray(r.chapters).map((ch) => {
          const c = ch as Record<string, unknown>;
          return {
            id: asNumber(c.id),
            unit: asString(c.unit),
            chapterNo: asNumber(c.chapterNo),
            title: asString(c.title),
            assetbundleName: asString(c.assetbundleName),
            episodes: asArray(c.episodes).map((ep) => {
              const e = ep as Record<string, unknown>;
              return {
                id: asNumber(e.id),
                chapterNo: asNumber(e.chapterNo),
                episodeNo: asNumber(e.episodeNo),
                episodeNoLabel: asOptionalString(e.episodeNoLabel),
                title: asString(e.title),
                assetbundleName: asString(e.assetbundleName),
                scenarioId: asString(e.scenarioId),
                unitStoryEpisodeGroupId: asOptionalNumber(e.unitStoryEpisodeGroupId),
                releaseConditionId: asOptionalNumber(e.releaseConditionId)
              };
            })
          };
        })
      };
      return unitStory;
    }),
  unitProfiles: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const unitProfile: StoryUnitProfile = {
        unit: asString(r.unit),
        unitName: asString(r.unitName),
        seq: asOptionalNumber(r.seq)
      };
      return unitProfile;
    }),
  unitStoryEpisodeGroups: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const group: StoryUnitEpisodeGroup = {
        id: asNumber(r.id),
        unit: asString(r.unit),
        unitEpisodeCategory: asString(r.unitEpisodeCategory),
        outline: asOptionalString(r.outline),
        assetbundleName: asOptionalString(r.assetbundleName)
      };
      return group;
    }),
  eventStories: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const eventStory: StoryEventStory = {
        id: asNumber(r.id),
        eventId: asNumber(r.eventId),
        assetbundleName: asString(r.assetbundleName),
        eventStoryEpisodes: asArray(r.eventStoryEpisodes).map((ep) => {
          const e = ep as Record<string, unknown>;
          return {
            id: asNumber(e.id),
            eventStoryId: asNumber(e.eventStoryId),
            episodeNo: asNumber(e.episodeNo),
            title: asString(e.title),
            assetbundleName: asString(e.assetbundleName),
            scenarioId: asString(e.scenarioId),
            releaseConditionId: asOptionalNumber(e.releaseConditionId)
          };
        })
      };
      return eventStory;
    }),
  events: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const event: StoryEvent = {
        id: asNumber(r.id),
        name: asString(r.name),
        eventType: asOptionalString(r.eventType),
        unit: asOptionalString(r.unit),
        assetBundleName: asOptionalString(r.assetbundleName),
        startAt: asOptionalNumber(r.startAt),
        endAt: asOptionalNumber(r.endAt)
      };
      return event;
    }),
  characterProfiles: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const profile: StoryCharacterProfile = {
        characterId: asNumber(r.characterId),
        scenarioId: asString(r.scenarioId)
      };
      return profile;
    }),
  cardEpisodes: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const releaseCondition = (r.releaseCondition ?? null) as Record<string, unknown> | null;
      const episode: StoryCardEpisode = {
        id: asNumber(r.id),
        cardId: asNumber(r.cardId),
        title: asString(r.title),
        scenarioId: asString(r.scenarioId),
        assetbundleName: asOptionalString(r.assetbundleName),
        // The API expands the top-level releaseConditionId into a full
        // releaseCondition record; recover the id for the typed shape.
        releaseConditionId: asOptionalNumber(releaseCondition?.id)
      };
      return episode;
    }),
  cards: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      // The list endpoint inlines the card's game character as a flat
      // object (`character.id` / `firstName` / `givenName` / `unit`) and expands
      // `cardRarityType` into a nested `cardRarity` record.
      const character = (r.character ?? null) as Record<string, unknown> | null;
      const cardRarity = (r.cardRarity ?? null) as Record<string, unknown> | null;
      const id = asNumber(r.id);
      const card: StoryCardSummary = {
        id,
        name: asString(r.prefix) || `#${id}`,
        assetBundleName: asOptionalString(r.assetbundleName),
        characterId: character ? asOptionalNumber(character.id) : undefined,
        characterName: character
          ? [asString(character.firstName), asString(character.givenName)]
              .filter(Boolean)
              .join(" ") || undefined
          : undefined,
        attr: asOptionalString(r.attr),
        rarityType: asOptionalString(cardRarity?.cardRarityType),
        initialSpecialTrainingStatus: asOptionalString(r.initialSpecialTrainingStatus),
        unit: character ? asOptionalString(character.unit) : undefined,
        supportUnit: asOptionalString(r.supportUnit)
      };
      return card;
    }),
  actionSets: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const actionSet: StoryActionSet = {
        id: asNumber(r.id),
        areaId: asNumber(r.areaId),
        scriptId: asOptionalString(r.scriptId),
        scenarioId: asOptionalString(r.scenarioId),
        // `character2ds.id` values; the picker maps them to game
        // character ids via the character2ds collection.
        characterIds: asArray(r.characterIds).map(asNumber)
      };
      return actionSet;
    }),
  areas: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const area: StoryArea = {
        id: asNumber(r.id),
        assetBundleName: asOptionalString(r.assetbundleName),
        areaType: asOptionalString(r.areaType),
        name: asOptionalString(r.name),
        subName: asOptionalString(r.subName),
        label: asOptionalString(r.label)
      };
      return area;
    }),
  specialStories: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const story: StorySpecialStory = {
        id: asNumber(r.id),
        title: asString(r.title),
        assetbundleName: asString(r.assetbundleName),
        episodes: asArray(r.episodes).map((ep) => {
          const e = ep as Record<string, unknown>;
          return {
            id: asNumber(e.id),
            episodeNo: asNumber(e.episodeNo),
            title: asString(e.title),
            assetbundleName: asString(e.assetbundleName),
            scenarioId: asString(e.scenarioId)
          };
        })
      };
      return story;
    }),
  character2ds: (raw) => raw,
  gameCharacters: (raw) =>
    asArray(raw).map((row) => {
      const r = row as Record<string, unknown>;
      const gameCharacter: StoryGameCharacter = {
        id: asNumber(r.id),
        firstName: asString(r.firstName),
        givenName: asString(r.givenName),
        unit: asOptionalString(r.unit)
      };
      return gameCharacter;
    }),
  mobCharacters: (raw) => raw,
  subGameCharacters: (raw) => raw
};

/**
 * Minimal runtime validation for the identity lookups. The character tables
 * are consumed as loose records; story resolution only uses the typed
 * collections above.
 */
export interface StoryCharacterTables {
  character2ds: {
    id: number;
    characterType: string;
    characterId: number;
    unit?: string;
    assetName?: string;
  }[];
  gameCharacterNames: Map<number, string>;
  mobCharacterNames: Map<number, string>;
  subGameCharacterNames: Map<number, string>;
}

interface StoryListRequest {
  baseUrl: string;
  fetch: typeof fetch;
  path: { region: string };
  query: { page: number; page_size: number; spoiler: boolean };
}

interface StoryListResponseLike {
  data?: { items?: Array<Record<string, unknown>>; pagination?: { has_next?: boolean } };
  error?: unknown;
  response?: Response;
}

const storyListEndpoints: Record<
  StoryCollectionName,
  (request: StoryListRequest) => Promise<StoryListResponseLike>
> = {
  unitStories: (request) => getUnitStoriesByRegionList(request),
  unitProfiles: (request) => getUnitProfilesByRegionList(request),
  unitStoryEpisodeGroups: (request) => getUnitStoryEpisodeGroupsByRegionList(request),
  eventStories: (request) => getEventStoriesByRegionList(request),
  events: (request) => getEventsByRegionList(request),
  characterProfiles: (request) => getCharacterProfilesByRegionList(request),
  cardEpisodes: (request) => getCardEpisodesByRegionList(request),
  cards: (request) => getCardsByRegionList(request),
  areas: (request) => getAreasByRegionList(request),
  actionSets: (request) => getActionSetsByRegionList(request),
  specialStories: (request) => getSpecialStoriesByRegionList(request),
  character2ds: (request) => getCharacter2DsByRegionList(request),
  gameCharacters: (request) => getGameCharactersByRegionList(request),
  mobCharacters: (request) => getMobCharactersByRegionList(request),
  subGameCharacters: (request) => getSubGameCharactersByRegionList(request)
};

const cacheKey = (region: StoryRouteRegion, name: StoryCollectionName): string =>
  `${region}:${name}`;

const evictIfNeeded = (now: number): void => {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key);
  }
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
};

/** Removes all trailing slashes. Equivalent to `.replace(/\/+$/, "")` but without regex backtracking. */
const stripTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") {
    end -= 1;
  }
  return value.slice(0, end);
};

const resolveApiBaseUrl = (options: StoryMasterDataClientOptions): string => {
  const base = stripTrailingSlashes(options.baseUrl ?? SEKAI_MASTER_API_BASE_URL?.trim() ?? "");
  if (!base) {
    throw new Error("Missing required environment variable: SEKAI_MASTER_API_BASE_URL");
  }
  return base;
};

/**
 * Reads one collection through its paginated list endpoint. A region whose
 * master data does not include the entity yet resolves to an empty array
 * flagged `unsynced` (regional rollouts happen at different times); any other
 * failure throws.
 */
const listCollection = async (
  region: StoryRouteRegion,
  name: StoryCollectionName,
  fetcher: typeof fetch,
  baseUrl: string
): Promise<{ rows: unknown[]; unsynced: boolean }> => {
  const endpoint = storyListEndpoints[name];
  const rows: unknown[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await endpoint({
      baseUrl,
      fetch: fetcher,
      path: { region },
      query: { page, page_size: PAGE_SIZE, spoiler: true }
    });
    if (response.error || !response.data) {
      const status = response.response?.status ?? 0;
      // Region data not synced for this entity — mirrors the previous
      // "collection missing on a regional mirror" tolerance.
      if (status === 503) return { rows: [], unsynced: true };
      throw new Error(`Failed to fetch story master data ${name} (${status || "unknown error"})`);
    }

    const items = Array.isArray(response.data.items) ? response.data.items : [];
    rows.push(...items);
    if (response.data.pagination?.has_next !== true) break;
  }

  return { rows, unsynced: false };
};

const loadCollection = async <T>(
  region: StoryRouteRegion,
  name: StoryCollectionName,
  options: StoryMasterDataClientOptions
): Promise<{ value: T; unsynced: boolean }> => {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const now = options.now ?? Date.now;
  const key = cacheKey(region, name);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now()) {
    return { value: cached.value as T, unsynced: cached.unsynced };
  }

  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const { rows, unsynced } = await listCollection(region, name, fetcher, baseUrl);
  const parsed = collectionParsers[name](rows) as T;
  evictIfNeeded(now());
  cache.set(key, {
    value: parsed,
    expiresAt: now() + (unsynced ? Math.min(ttlMs, UNSYNCED_TTL_MS) : ttlMs),
    unsynced
  });
  return { value: parsed, unsynced };
};

/**
 * Fetches one collection for a region through sekai-master-api and parses it
 * into the story feature's typed shape.
 */
export const fetchStoryCollection = async <T = unknown>(
  region: StoryRouteRegion,
  name: StoryCollectionName,
  options: StoryMasterDataClientOptions = {}
): Promise<T> => (await loadCollection<T>(region, name, options)).value;

/**
 * Fetches the typed collections needed to resolve stories for a region.
 * `unsyncedCollections` lists the requested collections the region has not
 * synced yet, so callers can tell "region has no data" from "no such story".
 */
export const fetchStoryCollections = async (
  region: StoryRouteRegion,
  names: readonly StoryCollectionName[],
  options: StoryMasterDataClientOptions = {}
): Promise<StoryMasterCollections> => {
  const unsyncedCollections: StoryCollectionName[] = [];
  const load = async <T>(name: StoryCollectionName): Promise<T> => {
    const { value, unsynced } = await loadCollection<T>(region, name, options);
    if (unsynced) unsyncedCollections.push(name);
    return value;
  };
  const [
    unitStories,
    unitProfiles,
    unitStoryEpisodeGroups,
    eventStories,
    events,
    characterProfiles,
    cardEpisodes,
    cards,
    gameCharacters,
    areas,
    actionSets,
    specialStories
  ] = await Promise.all([
    names.includes("unitStories") ? load<StoryUnitStory[]>("unitStories") : Promise.resolve([]),
    names.includes("unitProfiles") ? load<StoryUnitProfile[]>("unitProfiles") : Promise.resolve([]),
    names.includes("unitStoryEpisodeGroups")
      ? load<StoryUnitEpisodeGroup[]>("unitStoryEpisodeGroups")
      : Promise.resolve([]),
    names.includes("eventStories") ? load<StoryEventStory[]>("eventStories") : Promise.resolve([]),
    names.includes("events") ? load<StoryEvent[]>("events") : Promise.resolve([]),
    names.includes("characterProfiles")
      ? load<StoryCharacterProfile[]>("characterProfiles")
      : Promise.resolve([]),
    names.includes("cardEpisodes") ? load<StoryCardEpisode[]>("cardEpisodes") : Promise.resolve([]),
    names.includes("cards") ? load<StoryCardSummary[]>("cards") : Promise.resolve([]),
    names.includes("gameCharacters")
      ? load<StoryGameCharacter[]>("gameCharacters")
      : Promise.resolve([]),
    names.includes("areas") ? load<StoryArea[]>("areas") : Promise.resolve([]),
    names.includes("actionSets") ? load<StoryActionSet[]>("actionSets") : Promise.resolve([]),
    names.includes("specialStories")
      ? load<StorySpecialStory[]>("specialStories")
      : Promise.resolve([])
  ]);
  return {
    unitStories,
    unitProfiles,
    unitStoryEpisodeGroups,
    eventStories,
    events,
    characterProfiles,
    cardEpisodes,
    cards,
    gameCharacters,
    areas,
    actionSets,
    specialStories,
    unsyncedCollections
  };
};

/** Server-side event-list query mirroring the content-site filter set. */
export interface StoryEventListQuery {
  page: number;
  pageSize: number;
  sortBy: "startAt" | "id";
  sortOrder: "desc" | "asc";
  name?: string;
  eventTypes?: string[];
  /** Unit slugs; `"mixed"` is sent as the backend value `"none"`. */
  units?: string[];
}

export interface StoryEventListPagination {
  page: number;
  hasNext: boolean;
  total: number | null;
}
export interface StoryEventListPage {
  items: unknown[];
  pagination: StoryEventListPagination;
}

/**
 * Fetches one page of the events collection with the picker's server-side
 * filters applied (sort, name, event types, unit affiliations). Unlike the
 * other story collections this is not cached: the paginated list must reflect
 * filter changes immediately.
 */
export const fetchEventListPage = async (
  region: StoryRouteRegion,
  query: StoryEventListQuery,
  options: StoryMasterDataClientOptions = {}
): Promise<StoryEventListPage> => {
  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const requestQuery: Record<string, string | number | boolean> = {
    page: query.page,
    page_size: query.pageSize,
    spoiler: true,
    sort_by: query.sortBy,
    sort_order: query.sortOrder
  };
  if (query.name) requestQuery.name = query.name;
  if (query.eventTypes?.length) requestQuery.event_type = query.eventTypes.join(",");
  if (query.units?.length) {
    requestQuery.unit = query.units.map((unit) => (unit === "mixed" ? "none" : unit)).join(",");
  }

  const response = await getEventsByRegionList({
    baseUrl,
    fetch: fetcher,
    path: { region },
    query: requestQuery
  });
  if (response.error || !response.data) {
    const status = response.response?.status ?? 0;
    // Region not synced yet — same tolerance as the other story collections.
    if (status === 503) {
      return { items: [], pagination: { page: query.page, hasNext: false, total: null } };
    }
    throw new Error(`Failed to fetch event list (${status || "unknown error"})`);
  }
  const rows = Array.isArray(response.data.items) ? response.data.items : [];
  const pagination = (response.data as { pagination?: Record<string, unknown> }).pagination ?? {};
  return {
    items: rows,
    pagination: {
      page: query.page,
      hasNext: pagination.has_next === true,
      total: typeof pagination.total === "number" ? pagination.total : null
    }
  };
};

/**
 * Fetches the eventStories rows of one event through the lookup list
 * endpoint's `event_id` filter, avoiding a full collection download. One
 * event has only a handful of story rows, so a single large page always
 * covers it. Not cached: a drill-down should reflect the current master
 * data.
 */
export const fetchEventStoriesByEvent = async (
  region: StoryRouteRegion,
  eventId: number,
  options: StoryMasterDataClientOptions = {}
): Promise<StoryEventStory[]> => {
  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const response = await getEventStoriesByRegionList({
    baseUrl,
    fetch: fetcher,
    path: { region },
    query: { page: 1, page_size: 100, spoiler: true, event_id: String(eventId) }
  });
  if (response.error || !response.data) {
    const status = response.response?.status ?? 0;
    // Region not synced yet — same tolerance as the other story collections.
    if (status === 503) return [];
    throw new Error(`Failed to fetch event stories (${status || "unknown error"})`);
  }
  const rows = Array.isArray(response.data.items) ? response.data.items : [];
  return collectionParsers.eventStories(rows) as StoryEventStory[];
};

/** Server-side card-list query mirroring the content-site filter set. */
export interface StoryCardListQuery {
  page: number;
  pageSize: number;
  sortBy: "releaseAt" | "id";
  sortOrder: "desc" | "asc";
  name?: string;
  units?: string[];
  characters?: string[];
  skills?: string[];
  types?: string[];
  attrs?: string[];
  rarities?: string[];
  supportUnits?: string[];
  has3dmvCutIn?: boolean;
  /** Show cards that are not released yet; defaults to true. */
  spoiler?: boolean;
}

export interface StoryCardListPage {
  items: StoryCardSummary[];
  pagination: StoryEventListPagination;
}

/**
 * Fetches one page of the cards collection with the content-site filter set
 * applied server-side (sort, name, unit/character/skill/type/attr/rarity/
 * support unit, 3dmv cut-in, spoiler). Not cached: the paginated list must
 * reflect filter changes immediately.
 */
export const fetchCardListPage = async (
  region: StoryRouteRegion,
  query: StoryCardListQuery,
  options: StoryMasterDataClientOptions = {}
): Promise<StoryCardListPage> => {
  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const requestQuery: Record<string, string | number | boolean> = {
    page: query.page,
    page_size: query.pageSize,
    spoiler: query.spoiler ?? true,
    sort_by: query.sortBy,
    sort_order: query.sortOrder
  };
  if (query.name) requestQuery.name = query.name;
  if (query.units?.length) requestQuery.unit = query.units.join(",");
  if (query.characters?.length) requestQuery.character = query.characters.join(",");
  if (query.skills?.length) requestQuery.skill = query.skills.join(",");
  if (query.types?.length) requestQuery.type = query.types.join(",");
  if (query.attrs?.length) requestQuery.attr = query.attrs.join(",");
  if (query.rarities?.length) requestQuery.rarity = query.rarities.join(",");
  // sekai-master-api reads these filter keys in camelCase (same as content-site).
  if (query.supportUnits?.length) requestQuery.supportUnit = query.supportUnits.join(",");
  if (query.has3dmvCutIn) requestQuery.has3dmvCutIn = true;

  const response = await getCardsByRegionList({
    baseUrl,
    fetch: fetcher,
    path: { region },
    query: requestQuery
  });
  if (response.error || !response.data) {
    const status = response.response?.status ?? 0;
    // Region not synced yet — same tolerance as the other story collections.
    if (status === 503) {
      return { items: [], pagination: { page: query.page, hasNext: false, total: null } };
    }
    throw new Error(`Failed to fetch card list (${status || "unknown error"})`);
  }
  const rows = Array.isArray(response.data.items) ? response.data.items : [];
  const pagination = (response.data as { pagination?: Record<string, unknown> }).pagination ?? {};
  return {
    items: collectionParsers.cards(rows) as StoryCardSummary[],
    pagination: {
      page: query.page,
      hasNext: pagination.has_next === true,
      total: typeof pagination.total === "number" ? pagination.total : null
    }
  };
};

/**
 * Fetches the cardEpisodes rows of the given cards through the lookup list
 * endpoint's `card_id` filter, avoiding a full collection download. A
 * picker page holds a few dozen cards with at most a handful of episodes
 * each, so one maximum-size page (the API caps `page_size` at 100) always
 * covers them. Not cached.
 */
export const fetchCardEpisodesByCardIds = async (
  region: StoryRouteRegion,
  cardIds: number[],
  options: StoryMasterDataClientOptions = {}
): Promise<StoryCardEpisode[]> => {
  if (cardIds.length === 0) return [];
  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const response = await getCardEpisodesByRegionList({
    baseUrl,
    fetch: fetcher,
    path: { region },
    query: {
      page: 1,
      page_size: 100,
      spoiler: true,
      card_id: cardIds.join(",")
    }
  });
  if (response.error || !response.data) {
    const status = response.response?.status ?? 0;
    // Region not synced yet — same tolerance as the other story collections.
    if (status === 503) return [];
    throw new Error(`Failed to fetch card episodes (${status || "unknown error"})`);
  }
  const rows = Array.isArray(response.data.items) ? response.data.items : [];
  return collectionParsers.cardEpisodes(rows) as StoryCardEpisode[];
};

/**
 * Looks up one card's asset bundle name in its own region. Regions other than
 * jp ship card episodes without an `assetbundleName`; the card story scenario
 * lives under the card's bundle. Not cached: a single small request. Tells
 * "no such card / no bundle name" apart from "region has not synced cards".
 */
export type StoryCardAssetbundleLookup =
  { status: "ok"; assetbundleName: string } | { status: "not-found" } | { status: "unsynced" };

export const fetchStoryCardAssetbundleName = async (
  region: StoryRouteRegion,
  cardId: number,
  options: StoryMasterDataClientOptions = {}
): Promise<StoryCardAssetbundleLookup> => {
  const fetcher = options.fetch ?? fetch;
  const baseUrl = resolveApiBaseUrl(options);
  const response = await getCardsByRegionById({
    baseUrl,
    fetch: fetcher,
    path: { region, id: String(cardId) }
  });
  if (response.error || !response.data) {
    const status = response.response?.status ?? 0;
    if (status === 404) return { status: "not-found" };
    if (status === 503) return { status: "unsynced" };
    throw new Error(`Failed to fetch card ${cardId} (${status || "unknown error"})`);
  }
  const assetbundleName = asOptionalString(
    (response.data as Record<string, unknown>).assetbundleName
  );
  return assetbundleName ? { status: "ok", assetbundleName } : { status: "not-found" };
};

/** Fetches the character identity tables used for names and part voices. */
export const fetchStoryCharacterTables = async (
  region: StoryRouteRegion,
  options: StoryMasterDataClientOptions = {}
): Promise<StoryCharacterTables> => {
  const [character2ds, gameCharacters, mobCharacters, subGameCharacters] = await Promise.all([
    fetchStoryCollection<unknown>(region, "character2ds", options),
    fetchStoryCollection<unknown>(region, "gameCharacters", options),
    fetchStoryCollection<unknown>(region, "mobCharacters", options),
    fetchStoryCollection<unknown>(region, "subGameCharacters", options)
  ]);

  const gameCharacterNames = new Map<number, string>();
  for (const row of asArray(gameCharacters)) {
    const r = row as Record<string, unknown>;
    const id = asNumber(r.id);
    gameCharacterNames.set(
      id,
      [asString(r.firstName), asString(r.givenName)].filter(Boolean).join(" ")
    );
  }
  const mobCharacterNames = new Map<number, string>();
  for (const row of asArray(mobCharacters)) {
    const r = row as Record<string, unknown>;
    mobCharacterNames.set(asNumber(r.id), asString(r.name));
  }
  const subGameCharacterNames = new Map<number, string>();
  for (const row of asArray(subGameCharacters)) {
    const r = row as Record<string, unknown>;
    subGameCharacterNames.set(asNumber(r.id), asString(r.name));
  }

  const character2dRows = asArray(character2ds).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: asNumber(r.id),
      characterType: asString(r.characterType),
      characterId: asNumber(r.characterId),
      unit: asOptionalString(r.unit),
      assetName: asOptionalString(r.assetName)
    };
  });

  return {
    character2ds: character2dRows,
    gameCharacterNames,
    mobCharacterNames,
    subGameCharacterNames
  };
};

/** Test-only: clears the in-memory collection cache. */
export const clearStoryMasterDataCacheForTests = (): void => {
  cache.clear();
};
