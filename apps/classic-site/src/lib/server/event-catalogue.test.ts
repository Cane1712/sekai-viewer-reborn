import { describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[] | null>,
  getEventsByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getEventsByRegionList: sources.getEventsByRegionList
}));
vi.mock("./master-db-raw.js", () => ({
  isRawMasterRegion: (region: string) => region !== "cn",
  fetchRawMasterTable: async (_region: string, table: string) => sources.tables[table] ?? null
}));

import {
  DEFAULT_EVENT_LIST_QUERY,
  parseEventListQuery,
  toEventListSearchParams,
  type EventListQuery
} from "#classic/event-list-query.js";
import {
  buildEventCatalogue,
  fetchEventListPage,
  filterAndSortEvents,
  loadEventCatalogue,
  pageOf,
  sortCatalogueList
} from "./event-catalogue.js";

const day = 86_400_000;
const now = Date.UTC(2025, 0, 10);
const row = (id: number, name: string, startAt: number, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  eventType: "marathon",
  unit: "-",
  assetbundleName: `event_${id}`,
  startAt,
  aggregateAt: startAt + 8 * day,
  closedAt: startAt + 9 * day,
  ...extra
});

const catalogue = buildEventCatalogue(
  [
    row(1, "Bravo", now - 40 * day, { unit: "idol" }),
    row(2, "alpha", now - 20 * day, { eventType: "cheerful_carnival" }),
    row(3, "Charlie", now - 2 * day, { eventType: "world_bloom", unit: "street" }),
    row(4, "Delta", now + 10 * day)
  ],
  {
    deckBonuses: [
      { eventId: 1, cardAttr: "cool" },
      { eventId: 1, gameCharacterUnitId: 1 },
      { eventId: 2, cardAttr: "pure" },
      { eventId: 2, gameCharacterUnitId: 27 }
    ],
    stories: [
      { id: 10, eventId: 1 },
      { id: 20, eventId: 2 }
    ],
    storyUnits: [
      { eventStoryId: 10, unit: "idol", eventStoryUnitRelation: "main" },
      { eventStoryId: 20, unit: "street", eventStoryUnitRelation: "sub" }
    ],
    musics: [{ eventId: 3 }],
    characterUnits: [
      { id: 1, gameCharacterId: 1, unit: "light_sound" },
      { id: 21, gameCharacterId: 21, unit: "piapro" },
      { id: 27, gameCharacterId: 21, unit: "street" }
    ]
  }
);

const ids = (query: Partial<EventListQuery> = {}) =>
  filterAndSortEvents(catalogue, { ...DEFAULT_EVENT_LIST_QUERY, ...query }, now).map(
    (event) => event.id
  );

describe("event catalogue", () => {
  it("hides spoilers, sorts by start time and puts running events first", () => {
    expect(ids()).toEqual([3, 2, 1]);
    expect(ids({ spoiler: true, ongoingFirst: false })).toEqual([4, 3, 2, 1]);
    expect(ids({ sortBy: "id", sortOrder: "asc" })).toEqual([3, 1, 2]);
    expect(ids({ sortBy: "name", sortOrder: "asc", ongoingFirst: false })).toEqual([2, 1, 3]);
  });

  it("keeps events that start together in ascending id order in both directions", () => {
    const tied = buildEventCatalogue(
      [row(10, "B", now - 5 * day), row(2, "A", now - 5 * day), row(7, "C", now - 30 * day)],
      { deckBonuses: [], stories: [], storyUnits: [], musics: [], characterUnits: [] }
    );
    const order = (sortOrder: "asc" | "desc") =>
      filterAndSortEvents(
        tied,
        { ...DEFAULT_EVENT_LIST_QUERY, sortBy: "startAt", sortOrder, ongoingFirst: false },
        now
      ).map((event) => event.id);
    expect(order("desc")).toEqual([2, 10, 7]);
    expect(order("asc")).toEqual([7, 2, 10]);
  });

  it("applies classic's filters, which combine", () => {
    expect(ids({ eventTypes: ["cheerful_carnival", "world_bloom"] })).toEqual([3, 2]);
    expect(ids({ bonusAttrs: ["cool"] })).toEqual([1]);
    expect(ids({ keyStory: "incl" })).toEqual([1]);
    expect(ids({ keyStory: "excl", eventMusic: "incl" })).toEqual([3]);
    expect(ids({ unitType: "event", units: [] })).toEqual([2]);
    expect(ids({ unitType: "event", units: ["street"] })).toEqual([3]);
    expect(ids({ unitType: "eventStory", units: ["street"] })).toEqual([2]);
    expect(ids({ unitType: "eventStoryMain", units: ["idol"] })).toEqual([1]);
    // Without a unit type the units match the event unit or a story unit.
    expect(ids({ units: ["street"] })).toEqual([3, 2]);
    expect(ids({ bonusCharacters: [1] })).toEqual([1]);
    expect(ids({ bonusCharacters: [21], supportUnits: ["street"] })).toEqual([2]);
    expect(ids({ bonusCharacters: [21], supportUnits: ["idol"] })).toEqual([]);
    expect(ids({ startFrom: "2024-12-01", startTo: "2024-12-31" })).toEqual([2, 1]);
  });

  it("pages the list", () => {
    expect(pageOf([1, 2, 3, 4, 5], 2, 2, (n) => n * 10)).toEqual({
      items: [30, 40],
      pagination: { page: 2, pageSize: 2, total: 5, hasNext: true }
    });
  });

  it("round-trips the list query through the URL", () => {
    const query: EventListQuery = {
      ...DEFAULT_EVENT_LIST_QUERY,
      sortBy: "name",
      sortOrder: "asc",
      name: "best",
      eventTypes: ["marathon"],
      startFrom: "2024-01-01",
      unitType: "eventStory",
      units: ["idol", "street"],
      keyStory: "incl",
      bonusCharacters: [21],
      supportUnits: ["street"],
      spoiler: true,
      ongoingFirst: false
    };
    const params = toEventListSearchParams(query, 3);
    expect(params.get("page")).toBe("3");
    expect(parseEventListQuery(params)).toEqual(query);
    expect(toEventListSearchParams(DEFAULT_EVENT_LIST_QUERY).toString()).toBe("");
    expect(parseEventListQuery(new URLSearchParams("start_from=2024-02-30")).startFrom).toBeNull();
  });
});

describe("event catalogue sources", () => {
  it("reports a catalogue with a missing raw table incomplete, also when it is served again", async () => {
    sources.getEventsByRegionList.mockResolvedValue({
      data: { items: [row(1, "Bravo", now)], pagination: { total_pages: 1 } }
    });
    sources.tables = {
      eventDeckBonuses: [],
      eventStories: null,
      eventStoryUnits: [],
      eventMusics: [],
      gameCharacterUnits: []
    };
    const incompleteCalls = async () => {
      const onIncomplete = vi.fn();
      await fetchEventListPage(
        "https://api.test",
        "en",
        { ...DEFAULT_EVENT_LIST_QUERY, spoiler: true },
        1,
        onIncomplete
      );
      return onIncomplete.mock.calls.length;
    };

    expect(await incompleteCalls()).toBe(1);
    expect(await incompleteCalls()).toBe(1);
  });
});

describe("event catalogue rows", () => {
  it("skips rows without an id or name and table rows without their keys", () => {
    const built = buildEventCatalogue(
      [row(1, "Kept", now, { unit: "", eventType: 5 }), { id: 2, name: "" }, { name: "No id" }],
      {
        deckBonuses: [{ cardAttr: "cool" }, { eventId: 1, gameCharacterUnitId: 3 }],
        stories: [{ eventId: 1 }, { id: 10 }],
        storyUnits: [{ eventStoryId: 10 }, { unit: "idol" }],
        musics: [{ id: 1 }],
        characterUnits: [
          { id: 1, gameCharacterId: 1 },
          { id: 2, unit: "idol" },
          { gameCharacterId: 3, unit: "idol" }
        ]
      }
    );
    expect(built.events).toEqual([
      expect.objectContaining({
        id: 1,
        unit: null,
        eventType: null,
        bonusAttr: null,
        bonusCharacterUnitIds: [3],
        hasStory: false,
        storyUnits: [],
        hasMusic: false
      })
    ]);
    expect(built.characterUnits.size).toBe(0);
    expect(built.complete).toBe(true);
  });

  it("filters by a case-insensitive name and an open-ended start range", () => {
    expect(ids({ name: "ALP" })).toEqual([2]);
    expect(ids({ startFrom: "2024-12-15" })).toEqual([3, 2]);
    expect(ids({ eventMusic: "excl" })).toEqual([2, 1]);
  });

  it("matches a Virtual Singer bonus by its support unit and others by their character", () => {
    const withUnits = buildEventCatalogue([row(5, "Mixed", now - day)], {
      deckBonuses: [
        { eventId: 5, gameCharacterUnitId: 1 },
        { eventId: 5, gameCharacterUnitId: 99 }
      ],
      stories: [],
      storyUnits: [],
      musics: [],
      characterUnits: [{ id: 1, gameCharacterId: 1, unit: "light_sound" }]
    });
    const match = (bonusCharacters: number[], supportUnits: string[]) =>
      filterAndSortEvents(
        withUnits,
        { ...DEFAULT_EVENT_LIST_QUERY, bonusCharacters, supportUnits },
        now
      ).map((event) => event.id);
    expect(match([1, 21], ["street"])).toEqual([5]);
    expect(match([2], ["street"])).toEqual([]);
  });

  it("sorts ongoing entries first only when some are ongoing", () => {
    const entries = [
      { id: 1, name: "a", startAt: 1 },
      { id: 2, name: "b", startAt: null }
    ];
    const query = { sortBy: "startAt" as const, sortOrder: "asc" as const, ongoingFirst: true };
    expect(sortCatalogueList(entries, query, () => false).map((entry) => entry.id)).toEqual([2, 1]);
    expect(
      sortCatalogueList(entries, query, (entry) => entry.id === 1).map((entry) => entry.id)
    ).toEqual([1, 2]);
  });
});

describe("event catalogue loading", () => {
  it("reads every API page and the raw tables of the region", async () => {
    sources.getEventsByRegionList.mockReset();
    sources.getEventsByRegionList
      .mockResolvedValueOnce({
        data: { items: [row(1, "One", now)], pagination: { total_pages: 2 } }
      })
      .mockResolvedValueOnce({ data: { pagination: { total_pages: 2 } } });
    sources.tables = {
      eventDeckBonuses: [],
      eventStories: [],
      eventStoryUnits: [],
      eventMusics: [{ eventId: 1 }],
      gameCharacterUnits: []
    };
    const catalogue = await loadEventCatalogue("https://api.test/", "jp", false);
    expect(catalogue.events.map((event) => [event.id, event.hasMusic])).toEqual([[1, true]]);
    expect(catalogue.complete).toBe(true);
    expect(sources.getEventsByRegionList).toHaveBeenLastCalledWith({
      baseUrl: "https://api.test/api/v1",
      path: { region: "jp" },
      query: { page: 2, page_size: 100, spoiler: false, sort_by: "id", sort_order: "asc" }
    });
  });

  it("builds an incomplete catalogue without raw tables in a region that has none", async () => {
    sources.getEventsByRegionList.mockReset();
    sources.getEventsByRegionList.mockResolvedValue({ data: { items: [row(1, "One", now)] } });
    const catalogue = await loadEventCatalogue("https://api.test", "cn", false);
    expect(catalogue.events).toHaveLength(1);
    expect(catalogue.complete).toBe(false);
  });

  it("rejects when the event list cannot be read", async () => {
    sources.getEventsByRegionList.mockReset();
    sources.getEventsByRegionList.mockResolvedValue({ error: "boom" });
    await expect(loadEventCatalogue("https://api.test", "kr", true)).rejects.toThrow(
      "Failed to load events."
    );
  });
});
