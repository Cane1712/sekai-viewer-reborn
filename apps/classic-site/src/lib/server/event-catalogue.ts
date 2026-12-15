// The event list of a region with what the filters need, filtered, sorted and paged here. The
// master API has no list filters for bonuses, stories or songs, so those come from raw tables.
import { getEventsByRegionList } from "@platform/sekai-master-api-sdk";
import type { MysekaiPagination } from "#content/lib/domain/mysekai.js";
import {
  dateRangeBounds,
  isEventOngoing,
  type EventListEntry,
  type EventListQuery
} from "#classic/event-list-query.js";
import { getMasterApiV1BaseUrl } from "#content/lib/server/catalogue-data.js";
import { fetchRawMasterTable, isRawMasterRegion } from "./master-db-raw.js";
import { fetchRemainingPages, readTotalPages } from "./paged-requests.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

export const EVENT_LIST_PAGE_SIZE = 24;
const API_PAGE_SIZE = 100;
const MAX_API_PAGES = 50;
const CACHE_TTL_MS = 10 * 60 * 1000;

export type EventCatalogueEntry = EventListEntry & {
  /** The attribute bonus (a deck bonus without a character). */
  bonusAttr: string | null;
  /** Game character unit ids with a deck bonus. */
  bonusCharacterUnitIds: number[];
  hasStory: boolean;
  storyUnits: string[];
  storyMainUnits: string[];
  hasMusic: boolean;
};

export type GameCharacterUnitRow = { id: number; gameCharacterId: number; unit: string };

export type EventCatalogue = {
  events: EventCatalogueEntry[];
  characterUnits: Map<number, GameCharacterUnitRow>;
  /** False when a raw table could not be read, so its filters match nothing. */
  complete: boolean;
};

export type EventListPage = { items: EventListEntry[]; pagination: MysekaiPagination };

type Row = Record<string, unknown>;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

const fetchEventPage = async (baseUrl: string, region: string, spoiler: boolean, page: number) => {
  const response = await getEventsByRegionList({
    baseUrl: getMasterApiV1BaseUrl(baseUrl),
    path: { region },
    query: { page, page_size: API_PAGE_SIZE, spoiler, sort_by: "id", sort_order: "asc" }
  });
  if (response.error || !response.data) throw new Error("Failed to load events.");
  return response.data;
};

const fetchAllEvents = async (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<Row[]> => {
  const first = await fetchEventPage(baseUrl, region, spoiler, 1);
  const rest = await fetchRemainingPages(
    readTotalPages(first.pagination?.total_pages) ?? 1,
    MAX_API_PAGES,
    (page) => fetchEventPage(baseUrl, region, spoiler, page)
  );
  return [first, ...rest].flatMap((page) => (page.items ?? []) as Row[]);
};

const toEntry = (row: Row): EventListEntry | null => {
  const id = num(row.id);
  const name = str(row.name);
  if (id === null || name === null) return null;
  const unit = str(row.unit);
  return {
    id,
    name,
    eventType: str(row.eventType),
    unit: unit === "-" ? "none" : unit,
    assetbundleName: str(row.assetbundleName),
    startAt: num(row.startAt),
    aggregateAt: num(row.aggregateAt),
    closedAt: num(row.closedAt)
  };
};

export const buildEventCatalogue = (
  eventRows: readonly Row[],
  tables: {
    deckBonuses: readonly Row[] | null;
    stories: readonly Row[] | null;
    storyUnits: readonly Row[] | null;
    musics: readonly Row[] | null;
    characterUnits: readonly Row[] | null;
  }
): EventCatalogue => {
  const bonusesByEvent = new Map<number, Row[]>();
  for (const bonus of tables.deckBonuses ?? []) {
    const eventId = num(bonus.eventId);
    if (eventId === null) continue;
    const list = bonusesByEvent.get(eventId) ?? [];
    list.push(bonus);
    bonusesByEvent.set(eventId, list);
  }
  const storyByEvent = new Map<number, number>();
  for (const story of tables.stories ?? []) {
    const eventId = num(story.eventId);
    const id = num(story.id);
    if (eventId !== null && id !== null) storyByEvent.set(eventId, id);
  }
  const unitsByStory = new Map<number, { unit: string; main: boolean }[]>();
  for (const storyUnit of tables.storyUnits ?? []) {
    const storyId = num(storyUnit.eventStoryId);
    const unit = str(storyUnit.unit);
    if (storyId === null || unit === null) continue;
    const list = unitsByStory.get(storyId) ?? [];
    list.push({ unit, main: storyUnit.eventStoryUnitRelation === "main" });
    unitsByStory.set(storyId, list);
  }
  const musicEvents = new Set<number>();
  for (const music of tables.musics ?? []) {
    const eventId = num(music.eventId);
    if (eventId !== null) musicEvents.add(eventId);
  }
  const characterUnits = new Map<number, GameCharacterUnitRow>();
  for (const row of tables.characterUnits ?? []) {
    const id = num(row.id);
    const gameCharacterId = num(row.gameCharacterId);
    const unit = str(row.unit);
    if (id !== null && gameCharacterId !== null && unit !== null) {
      characterUnits.set(id, { id, gameCharacterId, unit });
    }
  }

  const events = eventRows.flatMap((row): EventCatalogueEntry[] => {
    const entry = toEntry(row);
    if (!entry) return [];
    const bonuses = bonusesByEvent.get(entry.id) ?? [];
    const attrBonus = bonuses.find(
      (bonus) => !num(bonus.gameCharacterUnitId) && str(bonus.cardAttr)
    );
    const storyId = storyByEvent.get(entry.id);
    const storyUnits = storyId === undefined ? [] : (unitsByStory.get(storyId) ?? []);
    return [
      {
        ...entry,
        bonusAttr: attrBonus ? str(attrBonus.cardAttr) : null,
        bonusCharacterUnitIds: [
          ...new Set(
            bonuses.flatMap((bonus) => {
              const id = num(bonus.gameCharacterUnitId);
              return id ? [id] : [];
            })
          )
        ],
        hasStory: storyId !== undefined,
        storyUnits: [...new Set(storyUnits.map((storyUnit) => storyUnit.unit))],
        storyMainUnits: [
          ...new Set(storyUnits.filter((storyUnit) => storyUnit.main).map((s) => s.unit))
        ],
        hasMusic: musicEvents.has(entry.id)
      }
    ];
  });

  return {
    events,
    characterUnits,
    complete: Object.values(tables).every((rows) => rows !== null)
  };
};

// Fresh for ten minutes, then served while it rebuilds in the background (for up to six
// hours if the sources stay down), so no list view waits on a rebuild once it has loaded. An
// incomplete catalogue counts as a failure: it never replaces a complete one.
const cache = createSwrCache<EventCatalogue>({
  freshMs: CACHE_TTL_MS,
  staleMs: 6 * 60 * 60 * 1000,
  maxEntries: 16,
  isFailure: (catalogue) => !catalogue.complete
});

/**
 * The region's event catalogue as the master API lists it with the visitor's spoiler setting. A
 * failed or incomplete build with no complete catalogue to fall back on is kept a minute.
 */
export const loadEventCatalogue = (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<EventCatalogue> =>
  cache.get(`${region}:${spoiler}`, () => buildRegionEventCatalogue(baseUrl, region, spoiler));

const buildRegionEventCatalogue = (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<EventCatalogue> => {
  const raw = <T = Row>(table: string): Promise<T[] | null> =>
    isRawMasterRegion(region) ? fetchRawMasterTable<T>(region, table) : Promise.resolve(null);
  return Promise.all([
    fetchAllEvents(baseUrl, region, spoiler),
    raw("eventDeckBonuses"),
    raw("eventStories"),
    raw("eventStoryUnits"),
    raw("eventMusics"),
    raw("gameCharacterUnits")
  ]).then(([events, deckBonuses, stories, storyUnits, musics, characterUnits]) =>
    buildEventCatalogue(events, { deckBonuses, stories, storyUnits, musics, characterUnits })
  );
};

const VIRTUAL_SINGER_MIN_ID = 21;

const matchesBonusCharacters = (
  event: EventCatalogueEntry,
  query: EventListQuery,
  characterUnits: Map<number, GameCharacterUnitRow>
): boolean => {
  const units = event.bonusCharacterUnitIds
    .map((id) => characterUnits.get(id))
    .filter((unit): unit is GameCharacterUnitRow => unit !== undefined);
  if (query.supportUnits.length === 0) {
    // Without a support unit, a character's own unit id is its character id.
    return event.bonusCharacterUnitIds.some((id) => query.bonusCharacters.includes(id));
  }
  if (query.bonusCharacters.some((id) => id >= VIRTUAL_SINGER_MIN_ID)) {
    return units.some((unit) =>
      unit.gameCharacterId >= VIRTUAL_SINGER_MIN_ID
        ? query.supportUnits.includes(unit.unit)
        : query.bonusCharacters.includes(unit.gameCharacterId)
    );
  }
  return units.some(
    (unit) =>
      (unit.gameCharacterId < VIRTUAL_SINGER_MIN_ID || unit.unit === "piapro") &&
      query.bonusCharacters.includes(unit.gameCharacterId)
  );
};

const matchesUnits = (event: EventCatalogueEntry, query: EventListQuery): boolean => {
  const eventUnit = (): boolean =>
    query.units.length > 0
      ? query.units.includes(event.unit ?? "")
      : event.unit === "none" || event.unit === null;
  switch (query.unitType) {
    case "event":
      return eventUnit();
    case "eventStory":
      return query.units.some((unit) => event.storyUnits.includes(unit));
    case "eventStoryMain":
      return query.units.some((unit) => event.storyMainUnits.includes(unit));
    default:
      // Units without a unit type match either unit.
      return (
        query.units.length === 0 ||
        query.units.includes(event.unit ?? "") ||
        query.units.some((unit) => event.storyUnits.includes(unit))
      );
  }
};

const compareText = new Intl.Collator(["ja", "en"], { numeric: true, sensitivity: "base" }).compare;

/** The query's sort, then the ongoing entries first when the setting asks for it. */
export const sortCatalogueList = <T extends { id: number; name: string; startAt: number | null }>(
  filtered: readonly T[],
  query: Pick<EventListQuery, "sortBy" | "sortOrder" | "ongoingFirst">,
  isOngoing: (entry: T) => boolean
): T[] => {
  const direction = query.sortOrder === "asc" ? 1 : -1;
  const sorted = [...filtered].sort((a, b) => {
    let order = a.id - b.id;
    if (query.sortBy === "name") order = compareText(a.name, b.name);
    else if (query.sortBy === "startAt") order = (a.startAt ?? 0) - (b.startAt ?? 0);
    // Ties keep the ascending id order in both directions, as on the card and music lists.
    return order * direction || a.id - b.id;
  });
  if (!query.ongoingFirst) return sorted;
  const ongoing = sorted.filter(isOngoing);
  return ongoing.length > 0 ? [...ongoing, ...sorted.filter((entry) => !isOngoing(entry))] : sorted;
};

/** The filters, then the sort, then running events first when the setting asks for it. */
export const filterAndSortEvents = (
  catalogue: EventCatalogue,
  query: EventListQuery,
  now: number = Date.now()
): EventCatalogueEntry[] => {
  const name = query.name.toLowerCase();
  const range = dateRangeBounds(query.startFrom, query.startTo);
  const filtered = catalogue.events.filter((event) => {
    if (!query.spoiler && (event.startAt ?? 0) > now) return false;
    if (name && !event.name.toLowerCase().includes(name)) return false;
    if (query.eventTypes.length > 0 && !query.eventTypes.includes(event.eventType as never)) {
      return false;
    }
    if (range.from !== null && (event.startAt ?? 0) < range.from) return false;
    if (range.to !== null && (event.startAt ?? 0) > range.to) return false;
    if (!matchesUnits(event, query)) return false;
    if (query.keyStory !== "both") {
      const isKey = event.storyMainUnits.length > 0;
      if ((query.keyStory === "incl") !== isKey) return false;
    }
    if (query.eventMusic !== "both" && (query.eventMusic === "incl") !== event.hasMusic) {
      return false;
    }
    if (
      query.bonusAttrs.length > 0 &&
      (event.bonusAttr === null || !query.bonusAttrs.includes(event.bonusAttr))
    ) {
      return false;
    }
    if (
      query.bonusCharacters.length > 0 &&
      !matchesBonusCharacters(event, query, catalogue.characterUnits)
    ) {
      return false;
    }
    return true;
  });

  return sortCatalogueList(filtered, query, (event) => isEventOngoing(event, now));
};

const toListEntry = (event: EventCatalogueEntry): EventListEntry => ({
  id: event.id,
  name: event.name,
  eventType: event.eventType,
  unit: event.unit,
  assetbundleName: event.assetbundleName,
  startAt: event.startAt,
  aggregateAt: event.aggregateAt,
  closedAt: event.closedAt
});

/** One page of a filtered and sorted list. */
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

/** One page of the event list; `onIncomplete` is called when the catalogue is incomplete. */
export const fetchEventListPage = async (
  baseUrl: string,
  region: string,
  query: EventListQuery,
  page = 1,
  onIncomplete: () => void = () => {}
): Promise<EventListPage> => {
  const catalogue = await loadEventCatalogue(baseUrl, region, query.spoiler);
  if (!catalogue.complete) onIncomplete();
  return pageOf(filterAndSortEvents(catalogue, query), page, EVENT_LIST_PAGE_SIZE, toListEntry);
};
