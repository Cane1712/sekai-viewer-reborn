import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getEventsByRegionList: vi.fn(),
  getCurrentEventMetadata: vi.fn(),
  getCachedMetadata: vi.fn(),
  loadRegionSongs: vi.fn(),
  loadMusicMetaCatalog: vi.fn(),
  loadRegionBoosts: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getEventsByRegionList: mocks.getEventsByRegionList
}));
vi.mock("#tools/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://api.test"
}));
vi.mock("#tools/lib/server/event-catalog.js", () => ({
  getCurrentEventMetadata: mocks.getCurrentEventMetadata
}));
vi.mock("#tools/lib/server/metadata-cache.js", () => ({
  getCachedMetadata: mocks.getCachedMetadata
}));
vi.mock("#tools/lib/server/network.js", () => ({
  withRequestTimeout: <T>(request: (signal: AbortSignal) => Promise<T>) =>
    request(new AbortController().signal)
}));
vi.mock("#tools/lib/server/region-charts.js", () => ({ loadRegionSongs: mocks.loadRegionSongs }));
vi.mock("#tools/lib/server/music-recommender.js", () => ({
  loadMusicMetaCatalog: mocks.loadMusicMetaCatalog
}));
vi.mock("#classic/server/asset-listing-base.js", () => ({
  getServerAssetBaseUrl: () => "https://internal-assets.test"
}));
vi.mock("#tools/lib/server/region-boosts.js", () => ({
  loadRegionBoosts: mocks.loadRegionBoosts
}));
import { defaultEventCalcInputs, type EventCalcInputs } from "#classic/event-calc/query.js";
import { MUSIC_META_SOURCES } from "#classic/music-recommender/music-recommender.js";
import type { EventCalcMusicMeta } from "#classic/event-calc/score-calc.js";
import type { RegionSongs } from "#tools/lib/server/region-charts.js";
import {
  computeEventCalcResult,
  createEventCalcDependencies,
  loadEventCalcEvents,
  loadEventCalcOptions,
  type EventCalcResultDependencies
} from "./event-calc";

const meta = (musicId: number, difficulty: string, eventRate = 100): EventCalcMusicMeta => ({
  musicId,
  difficulty,
  musicTime: 90,
  eventRate,
  baseScore: 1,
  skillScoreSolo: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
  feverScore: 0.3
});

const songs: RegionSongs = {
  status: "available",
  songs: new Map([
    [1, { title: "Song One", assetBundleName: null, levels: { master: 30 }, availableRegions: [] }],
    [2, { title: "Song Two", assetBundleName: null, levels: { master: 28 }, availableRegions: [] }]
  ])
};

const deps = (overrides: Partial<EventCalcResultDependencies> = {}) => ({
  // Song 3 is not in the region list, and song 1 has no expert chart there.
  loadMetas: vi.fn(async () => [
    meta(1, "master"),
    meta(1, "expert"),
    meta(2, "master", 200),
    meta(3, "master")
  ]),
  loadSongs: vi.fn(async () => songs),
  loadEvents: vi.fn(async () => [
    { id: 10, name: "Current", eventType: "marathon" },
    { id: 9, name: "Older", eventType: "cheerful_carnival" }
  ]),
  loadCurrentEventId: vi.fn(async () => 10),
  // The JP boost table (the fixture of the Reborn recommender's server test).
  loadBoosts: vi.fn(async () => ({
    status: "available" as const,
    boosts: [1, 5, 10, 15, 20, 25, 27, 29, 31, 33, 35].map((eventPointRate, costBoost) => ({
      costBoost,
      eventPointRate
    }))
  })),
  ...overrides
});

const inputs = (overrides: Partial<EventCalcInputs> = {}): EventCalcInputs => ({
  ...defaultEventCalcInputs(),
  teamPower: 200_000,
  skills: [100, 100, 100, 100, 100],
  eventBonusRate: 50,
  boostCost: 1,
  ...overrides
});

describe("event planner server result", () => {
  it("asks for the team power before loading anything", async () => {
    const dependencies = deps();
    expect(await computeEventCalcResult(inputs({ teamPower: 0 }), dependencies)).toEqual({
      status: "unavailable",
      reason: "power"
    });
    expect(dependencies.loadMetas).not.toHaveBeenCalled();
  });

  it("compares the region's charts for the current event's type", async () => {
    const result = await computeEventCalcResult(inputs(), deps());
    expect(result).toMatchObject({
      status: "songs",
      rows: [
        { musicId: 2, title: "Song Two", level: 28, eventPoint: 2520 },
        { musicId: 1, title: "Song One", level: 30, eventPoint: 1260 }
      ]
    });
  });

  it("plans one song toward a target", async () => {
    const result = await computeEventCalcResult(
      inputs({ songMode: "only_one", musicId: 1, currentPoint: 10_000, targetPoint: 100_000 }),
      deps()
    );
    expect(result).toMatchObject({
      status: "target",
      title: "Song One",
      eventPoint: 1260,
      playCount: 72,
      boostUsed: 72,
      totalPoint: 100_720
    });
  });

  it("reports a missing event, chart or catalog", async () => {
    expect(await computeEventCalcResult(inputs({ eventId: 404 }), deps())).toEqual({
      status: "unavailable",
      reason: "event"
    });
    expect(
      await computeEventCalcResult(
        inputs({ songMode: "only_one", musicId: 1, difficulty: "expert" }),
        deps()
      )
    ).toEqual({ status: "unavailable", reason: "song" });
    expect(
      await computeEventCalcResult(inputs(), deps({ loadMetas: vi.fn(async () => null) }))
    ).toEqual({ status: "unavailable", reason: "metas" });
  });

  it("reports a song list that cannot be read", async () => {
    expect(
      await computeEventCalcResult(
        inputs(),
        deps({ loadSongs: vi.fn(async (): Promise<RegionSongs> => ({ status: "unavailable" })) })
      )
    ).toEqual({ status: "unavailable", reason: "songs" });
  });

  it("plans the region's first song when none is picked", async () => {
    expect(
      await computeEventCalcResult(inputs({ songMode: "only_one", musicId: null }), deps())
    ).toMatchObject({ status: "target", musicId: 1, title: "Song One" });
  });

  it("uses the newest event between events, as the picker shows", async () => {
    const result = await computeEventCalcResult(
      inputs(),
      deps({ loadCurrentEventId: vi.fn(async () => null) })
    );
    expect(result.status).toBe("songs");
  });

  it("needs no event for a custom event or Challenge Live", async () => {
    const dependencies = deps();
    const result = await computeEventCalcResult(
      inputs({ playMode: "challenge_live" }),
      dependencies
    );
    expect(result.status).toBe("songs");
    expect(dependencies.loadEvents).not.toHaveBeenCalled();
    expect(dependencies.loadBoosts).not.toHaveBeenCalled();
  });

  it("multiplies by the region's boost table", async () => {
    // floor(168 x 1.5) = 252 per live before the boost; cost 5 is x25 in the table.
    const result = await computeEventCalcResult(
      inputs({
        boostCost: 5,
        songMode: "only_one",
        musicId: 1,
        currentPoint: 0,
        targetPoint: 6300
      }),
      deps()
    );
    expect(result).toMatchObject({
      status: "target",
      eventPoint: 6300,
      playCount: 1,
      boostUsed: 5
    });
  });

  it("says so when the boost table cannot be read or lacks the cost", async () => {
    const noTable = deps({ loadBoosts: vi.fn(async () => ({ status: "unavailable" as const })) });
    expect(await computeEventCalcResult(inputs(), noTable)).toEqual({
      status: "unavailable",
      reason: "boosts"
    });
    // Without a boost nothing is looked up.
    expect((await computeEventCalcResult(inputs({ boostCost: 0 }), noTable)).status).toBe("songs");
    const shortTable = deps({
      loadBoosts: vi.fn(async () => ({
        status: "available" as const,
        boosts: [{ costBoost: 0, eventPointRate: 1 }]
      }))
    });
    expect(await computeEventCalcResult(inputs(), shortTable)).toEqual({
      status: "unavailable",
      reason: "boost"
    });
  });

  it("marks multiplayer, Challenge Live and Cheerful Carnival results as estimates", async () => {
    expect(await computeEventCalcResult(inputs(), deps())).toMatchObject({ estimate: false });
    for (const overrides of [
      { playMode: "multi" as const },
      { playMode: "challenge_live" as const },
      { eventId: 9 }
    ]) {
      expect(await computeEventCalcResult(inputs(overrides), deps())).toMatchObject({
        estimate: true
      });
    }
  });
});

const eventPage = (items: unknown[], hasNext = false) => ({
  data: { items, pagination: { has_next: hasNext } }
});

describe("event planner event list", () => {
  beforeEach(() => {
    mocks.getCachedMetadata.mockImplementation(
      async (_key: string, loader: () => Promise<unknown>) => loader()
    );
  });

  it("reads every page, newest first, and keeps only named events with a valid id", async () => {
    mocks.getEventsByRegionList
      .mockResolvedValueOnce(
        eventPage(
          [
            { id: 12, name: "Newest", eventType: "marathon" },
            { id: 0, name: "Bad id" },
            { id: 1.5, name: "Fractional id" },
            { id: "11", name: "String id" },
            { id: 11, name: "  " },
            "not an event"
          ],
          true
        )
      )
      .mockResolvedValueOnce(eventPage([{ id: 10, name: "Older", eventType: 7 }]));
    expect(await loadEventCalcEvents("jp")).toEqual([
      { id: 12, name: "Newest", eventType: "marathon" },
      { id: 10, name: "Older", eventType: null }
    ]);
    expect(mocks.getEventsByRegionList).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        baseUrl: "https://api.test",
        path: { region: "jp" },
        query: { page: 2, page_size: 100, sort_by: "startAt", sort_order: "desc" }
      })
    );
    expect(mocks.getCachedMetadata).toHaveBeenCalledWith(
      "event-calc-events|https://api.test|jp",
      expect.any(Function),
      300_000,
      expect.any(Function)
    );
  });

  it("caches only a non-empty list", async () => {
    mocks.getEventsByRegionList.mockResolvedValue(eventPage([]));
    await loadEventCalcEvents("jp");
    const isCacheable = mocks.getCachedMetadata.mock.lastCall?.[3] as (value: unknown) => boolean;
    expect(isCacheable(null)).toBe(false);
    expect(isCacheable([])).toBe(false);
    expect(isCacheable([{ id: 1, name: "One", eventType: null }])).toBe(true);
  });

  it("stops after the page cap when the API always reports a next page", async () => {
    mocks.getEventsByRegionList.mockImplementation(async () =>
      eventPage([{ id: 1, name: "Loop" }], true)
    );
    expect(await loadEventCalcEvents("jp")).toHaveLength(20);
    expect(mocks.getEventsByRegionList).toHaveBeenCalledTimes(20);
  });

  it("answers null for an error, a malformed page or a thrown request", async () => {
    mocks.getEventsByRegionList.mockResolvedValueOnce({ error: "boom" });
    expect(await loadEventCalcEvents("jp")).toBeNull();
    mocks.getEventsByRegionList.mockResolvedValueOnce(null);
    expect(await loadEventCalcEvents("jp")).toBeNull();
    mocks.getEventsByRegionList.mockResolvedValueOnce({ data: { items: "none" } });
    expect(await loadEventCalcEvents("jp")).toBeNull();
    mocks.getEventsByRegionList.mockRejectedValueOnce(new Error("offline"));
    expect(await loadEventCalcEvents("jp")).toBeNull();
  });
});

describe("event planner options", () => {
  beforeEach(() => {
    mocks.getCachedMetadata.mockImplementation(
      async (_key: string, loader: () => Promise<unknown>) => loader()
    );
    mocks.getEventsByRegionList.mockResolvedValue(
      eventPage([{ id: 10, name: "Current", eventType: "marathon" }])
    );
    mocks.loadRegionSongs.mockResolvedValue({
      status: "available",
      songs: new Map([
        [2, { title: null, assetBundleName: null, levels: {}, availableRegions: [] }],
        [1, { title: "Song One", assetBundleName: null, levels: {}, availableRegions: [] }]
      ])
    });
    mocks.getCurrentEventMetadata.mockResolvedValue({ metadata: { id: 10 } });
  });

  it("lists the events, the songs in id order and the current event", async () => {
    expect(await loadEventCalcOptions("jp")).toEqual({
      status: "available",
      events: [{ id: 10, name: "Current", eventType: "marathon" }],
      songs: [
        { id: 1, title: "Song One" },
        { id: 2, title: "#2" }
      ],
      currentEventId: 10
    });
    expect(mocks.loadRegionSongs).toHaveBeenCalledWith("https://api.test", "jp");
  });

  it("is unavailable without the event list or the song list", async () => {
    mocks.getCachedMetadata.mockRejectedValueOnce(new Error("offline"));
    mocks.getCurrentEventMetadata.mockRejectedValueOnce(new Error("offline"));
    expect(await loadEventCalcOptions("jp")).toMatchObject({
      status: "unavailable",
      events: [],
      currentEventId: null
    });
    mocks.loadRegionSongs.mockRejectedValueOnce(new Error("offline"));
    mocks.getCurrentEventMetadata.mockResolvedValueOnce({ metadata: null });
    expect(await loadEventCalcOptions("jp")).toEqual({
      status: "unavailable",
      events: [{ id: 10, name: "Current", eventType: "marathon" }],
      songs: [],
      currentEventId: null
    });
  });
});

describe("event planner dependencies", () => {
  const fetcher = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();

  beforeEach(() => {
    mocks.getCachedMetadata.mockImplementation(
      async (_key: string, loader: () => Promise<unknown>) => loader()
    );
  });

  it("keeps only metas that carry the multiplayer coefficients", async () => {
    const solo = { ...meta(2, "master"), skillScoreMulti: undefined, feverScore: undefined };
    mocks.loadMusicMetaCatalog.mockResolvedValue({
      status: "available",
      items: [meta(1, "master"), solo]
    });
    expect(await createEventCalcDependencies("jp", fetcher).loadMetas()).toEqual([
      meta(1, "master")
    ]);
    expect(mocks.loadMusicMetaCatalog).toHaveBeenCalledWith("sekai-best", expect.any(Function));
  });

  it("reads the song data from the server's asset base", async () => {
    mocks.loadMusicMetaCatalog.mockResolvedValue({ status: "unavailable" });
    await createEventCalcDependencies("jp", fetcher).loadMetas();
    const [, songDataFetcher] = mocks.loadMusicMetaCatalog.mock.lastCall ?? [];
    await songDataFetcher(MUSIC_META_SOURCES["sekai-best"].url);
    expect(fetcher).toHaveBeenLastCalledWith(
      "https://internal-assets.test/sekai-best-assets/music_metas.json",
      undefined
    );
  });

  it("answers no metas when the catalog cannot be read", async () => {
    mocks.loadMusicMetaCatalog.mockResolvedValue({ status: "unavailable" });
    expect(await createEventCalcDependencies("jp", fetcher).loadMetas()).toBeNull();
  });

  it("turns failed loads into unavailable or null answers", async () => {
    mocks.loadRegionSongs.mockRejectedValue(new Error("offline"));
    mocks.loadRegionBoosts.mockRejectedValue(new Error("offline"));
    mocks.getCachedMetadata.mockRejectedValue(new Error("offline"));
    mocks.getCurrentEventMetadata.mockRejectedValue(new Error("offline"));
    const dependencies = createEventCalcDependencies("jp", fetcher);
    expect(await dependencies.loadSongs()).toEqual({ status: "unavailable" });
    expect(await dependencies.loadBoosts()).toEqual({ status: "unavailable" });
    expect(await dependencies.loadEvents()).toBeNull();
    expect(await dependencies.loadCurrentEventId()).toBeNull();
  });

  it("passes the loaded songs, boosts, events and current event through", async () => {
    mocks.loadRegionSongs.mockResolvedValue(songs);
    mocks.loadRegionBoosts.mockResolvedValue({ status: "available", boosts: [] });
    mocks.getEventsByRegionList.mockResolvedValue(eventPage([{ id: 3, name: "Three" }]));
    mocks.getCurrentEventMetadata.mockResolvedValueOnce({ metadata: { id: 3 } });
    const dependencies = createEventCalcDependencies("en", fetcher);
    expect(await dependencies.loadSongs()).toBe(songs);
    expect(await dependencies.loadBoosts()).toEqual({ status: "available", boosts: [] });
    expect(mocks.loadRegionBoosts).toHaveBeenCalledWith("https://api.test", "en");
    expect(await dependencies.loadEvents()).toEqual([{ id: 3, name: "Three", eventType: null }]);
    expect(await dependencies.loadCurrentEventId()).toBe(3);
    mocks.getCurrentEventMetadata.mockResolvedValueOnce({});
    expect(await dependencies.loadCurrentEventId()).toBeNull();
  });
});
