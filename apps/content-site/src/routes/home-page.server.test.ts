import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_REGION } from "#lib/i18n/region.js";
import { SHARED_PREFERRED_REGION_COOKIE_NAME as PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";

const {
  getCardsByRegionList,
  getEventsByRegionById,
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getGachasByRegionList,
  getMusicsByRegionList,
  getVersions,
  loadGameNews
} = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  getEventsByRegionById: vi.fn(),
  getEventsByRegionByIdBonuses: vi.fn(),
  getEventsByRegionCurrent: vi.fn(),
  getGachasByRegionList: vi.fn(),
  getMusicsByRegionList: vi.fn(),
  getVersions: vi.fn(),
  loadGameNews: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionList,
  getEventsByRegionById,
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getGachasByRegionList,
  getMusicsByRegionList,
  getVersions
}));

vi.mock("#lib/server/game-news.js", () => ({ loadGameNews }));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

const { fetchUnitProfiles, toUnitProfileMap } = vi.hoisted(() => ({
  fetchUnitProfiles: vi.fn(),
  toUnitProfileMap: vi.fn()
}));
vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles, toUnitProfileMap }));

import { load } from "./+page.server";

type HomepageLatestData = {
  region: string;
  cards: { id: string; initialSpecialTrainingStatus: string | null }[];
  gachas: { id: string }[];
};

type HomepageRegionData = {
  region: string;
  card: { region: string };
  latestData: HomepageLatestData;
  news: HomepageNewsResult;
};

type HomepageNewsResult =
  { status: "ready"; items: unknown[] } | { status: "empty" | "error" | "unavailable" };

const emptyListResponse = {
  data: {
    items: [],
    pagination: { page: 1, page_size: 10, has_next: false, total: 0, total_pages: 1 }
  }
};

const privateEnv = vi.hoisted(() => ({ PAGE_CACHE: "" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PAGE_CACHE() {
    return privateEnv.PAGE_CACHE;
  }
}));

const loadHomepageRegionData = async (
  search = "",
  savedRegionCookie?: string,
  locals: App.Locals = {}
): Promise<HomepageRegionData> => {
  const result = (await load({
    url: new URL(`https://viewer.example/${search}`),
    cookies: {
      get: (name: string) => (name === PREFERRED_REGION_COOKIE_NAME ? savedRegionCookie : undefined)
    },
    locals,
    fetch: vi.fn()
  } as unknown as Parameters<typeof load>[0])) as {
    initialRegion: string;
    initialCard: Promise<HomepageRegionData["card"]>;
    initialLatestData: Promise<HomepageLatestData>;
    initialNews: Promise<HomepageNewsResult>;
  };
  const [card, latestData, news] = await Promise.all([
    result.initialCard,
    result.initialLatestData,
    result.initialNews
  ]);

  return { region: result.initialRegion, card, latestData, news };
};

const loadHomepagePage = async () => {
  const result = (await load({
    url: new URL("https://viewer.example/"),
    cookies: { get: () => undefined },
    fetch: vi.fn(),
    locals: {}
  } as unknown as Parameters<typeof load>[0])) as {
    versionsByRegion: unknown;
    initialCard: Promise<unknown>;
    initialLatestData: Promise<unknown>;
    initialNews: Promise<unknown>;
  };

  await Promise.all([result.initialCard, result.initialLatestData, result.initialNews]);
  return result;
};

describe("homepage latest gacha loading", () => {
  beforeEach(() => {
    getCardsByRegionList.mockReset();
    getEventsByRegionCurrent.mockReset();
    getEventsByRegionById.mockReset();
    getEventsByRegionByIdBonuses.mockReset();
    getMusicsByRegionList.mockReset();
    getVersions.mockReset();
    getMasterApiBaseUrl.mockReset();
    fetchUnitProfiles.mockReset();
    toUnitProfileMap.mockReset();
    getCardsByRegionList.mockResolvedValue({ data: { items: [] } });
    getEventsByRegionCurrent.mockResolvedValue({ data: null });
    getEventsByRegionById.mockResolvedValue({ data: {} });
    getEventsByRegionByIdBonuses.mockResolvedValue({ data: {} });
    getMusicsByRegionList.mockResolvedValue({ data: { items: [] } });
    getVersions.mockResolvedValue({ data: {} });
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockResolvedValue([]);
    toUnitProfileMap.mockReturnValue({});
    getGachasByRegionList.mockReset();
    loadGameNews.mockReset();
    loadGameNews.mockResolvedValue({ status: "empty" });
  });

  it("preserves special-training metadata for homepage card thumbnails", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: {
        items: [
          {
            id: "trained-card",
            prefix: "Trained card",
            assetbundleName: "trained_card",
            attr: "cute",
            cardRarity: { cardRarityType: "rarity_4" },
            initialSpecialTrainingStatus: "done"
          }
        ]
      }
    });
    getGachasByRegionList.mockResolvedValue(emptyListResponse);

    const regionData = await loadHomepageRegionData();

    expect(regionData.latestData.cards).toEqual([
      expect.objectContaining({ id: "trained-card", initialSpecialTrainingStatus: "done" })
    ]);
  });

  it("requests ongoing gachas first with only the display-sized page", async () => {
    const now = Date.now();
    getGachasByRegionList.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: "ongoing-new",
            name: "Ongoing new",
            startAt: now - 1_000,
            endAt: now + 10_000
          },
          {
            id: "ongoing-old",
            name: "Ongoing old",
            startAt: now - 2_000,
            endAt: now + 20_000
          }
        ],
        pagination: { page: 1, page_size: 2, has_next: false }
      }
    });

    const regionData = await loadHomepageRegionData();

    expect(getGachasByRegionList).toHaveBeenCalledTimes(1);
    expect(getGachasByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "jp" },
      query: {
        page: 1,
        page_size: 2,
        spoiler: false,
        ongoing: true,
        sort_by: "startAt",
        sort_order: "desc"
      }
    });
    expect(regionData.latestData.gachas.map((gacha) => gacha.id)).toEqual([
      "ongoing-new",
      "ongoing-old"
    ]);
  });

  it("fills the remaining slot after deduplication with a full-sized ordinary latest query", async () => {
    const now = Date.now();
    getGachasByRegionList
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ongoing",
              name: "Ongoing",
              startAt: now - 10_000,
              endAt: now + 10_000
            }
          ],
          pagination: { page: 1, page_size: 2, has_next: false }
        }
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ongoing",
              name: "Duplicate ongoing",
              startAt: now - 10_000,
              endAt: now + 10_000
            },
            {
              id: "ended-new",
              name: "Ended new",
              startAt: now - 1_000,
              endAt: now - 500
            },
            {
              id: "future",
              name: "Future",
              startAt: now + 10_000,
              endAt: now + 20_000
            }
          ],
          pagination: { page: 1, page_size: 1, has_next: false }
        }
      });

    const regionData = await loadHomepageRegionData();
    const requests = getGachasByRegionList.mock.calls.map(([request]) => request);

    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      path: { region: "jp" },
      query: { page: 1, page_size: 2, ongoing: true }
    });
    expect(requests[1]).toMatchObject({
      path: { region: "jp" },
      query: {
        page: 1,
        page_size: 2,
        spoiler: false,
        sort_by: "startAt",
        sort_order: "desc"
      }
    });
    expect(requests[1].query).not.toHaveProperty("ongoing");
    expect(regionData.latestData.gachas.map((gacha) => gacha.id)).toEqual(["ongoing", "ended-new"]);
  });

  it("uses the full gap and excludes future, invalid, and duplicate entries", async () => {
    const now = Date.now();
    getGachasByRegionList
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "future-ongoing",
              name: "Future",
              startAt: now + 10_000,
              endAt: now + 20_000
            },
            {
              id: "invalid-ongoing",
              name: "Invalid",
              startAt: "not-a-date",
              endAt: now + 20_000
            }
          ],
          pagination: { page: 1, page_size: 2, has_next: false }
        }
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ended-new",
              name: "Ended new",
              startAt: now - 1_000,
              endAt: now - 500
            },
            {
              id: "ended-new",
              name: "Duplicate ended new",
              startAt: now - 1_000,
              endAt: now - 500
            },
            {
              id: "ended-old",
              name: "Ended old",
              startAt: now - 2_000,
              endAt: now - 1_500
            },
            {
              id: "future",
              name: "Future",
              startAt: now + 10_000,
              endAt: now + 20_000
            },
            { id: "invalid", name: "Invalid", startAt: "not-a-date", endAt: now }
          ],
          pagination: { page: 1, page_size: 2, has_next: false }
        }
      });

    const regionData = await loadHomepageRegionData();
    const requests = getGachasByRegionList.mock.calls.map(([request]) => request);

    expect(requests).toHaveLength(2);
    expect(requests.map((request) => request.query.page_size)).toEqual([2, 2]);
    expect(regionData.latestData.gachas.map((gacha) => gacha.id)).toEqual([
      "ended-new",
      "ended-old"
    ]);
  });

  it("does not issue a fallback query after two valid ongoing gachas", async () => {
    const now = Date.now();
    getGachasByRegionList.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: "ongoing-new",
            name: "Ongoing new",
            startAt: now - 1_000,
            endAt: now + 10_000
          },
          {
            id: "ongoing-old",
            name: "Ongoing old",
            startAt: now - 2_000,
            endAt: now + 20_000
          },
          {
            id: "ongoing-new",
            name: "Duplicate ongoing",
            startAt: now - 1_000,
            endAt: now + 10_000
          },
          {
            id: "future",
            name: "Future",
            startAt: now + 10_000,
            endAt: now + 20_000
          }
        ],
        pagination: { page: 1, page_size: 2, has_next: true }
      }
    });

    const regionData = await loadHomepageRegionData();

    expect(getGachasByRegionList).toHaveBeenCalledTimes(1);
    expect(regionData.latestData.gachas.map((gacha) => gacha.id)).toEqual([
      "ongoing-new",
      "ongoing-old"
    ]);
  });

  it("prefetches only the default region for homepage data", async () => {
    const regionData = await loadHomepageRegionData();

    expect(regionData.region).toBe(DEFAULT_REGION);
    expect(getCardsByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      DEFAULT_REGION
    ]);
    expect(getEventsByRegionCurrent.mock.calls.map(([request]) => request.path.region)).toEqual([
      DEFAULT_REGION
    ]);
    expect(getMusicsByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      DEFAULT_REGION
    ]);
    expect(getGachasByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      DEFAULT_REGION
    ]);
    expect(loadGameNews.mock.calls.map(([region]) => region)).toEqual([DEFAULT_REGION]);
  });

  it.each([
    ["", false],
    ["?spoiler=true", true]
  ] as const)("loads the latest data with the page's spoiler query %j", async (search, spoiler) => {
    await loadHomepageRegionData(search);

    expect(getCardsByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ spoiler }) })
    );
  });

  it.each([
    ["?region=kr", "kr"],
    ["?region=kr&spoiler=true", "kr"],
    ["?region=xx", DEFAULT_REGION],
    ["", DEFAULT_REGION]
  ])("loads the region of the URL %j and never the saved cookie", async (search, region) => {
    const regionData = await loadHomepageRegionData(search, "tw");

    expect(regionData.region).toBe(region);
    expect(getCardsByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      region
    ]);
    expect(getEventsByRegionCurrent.mock.calls.map(([request]) => request.path.region)).toEqual([
      region
    ]);
    expect(getMusicsByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      region
    ]);
    expect(getGachasByRegionList.mock.calls.map(([request]) => request.path.region)).toEqual([
      region
    ]);
    expect(loadGameNews.mock.calls.map(([newsRegion]) => newsRegion)).toEqual([region]);
  });

  it("isolates a rejected initial-region game news load", async () => {
    loadGameNews.mockRejectedValueOnce(new Error("news unavailable"));

    const regionData = await loadHomepageRegionData();

    expect(regionData.news).toEqual({ status: "error" });
    expect(loadGameNews.mock.calls.map(([region]) => region)).toEqual([DEFAULT_REGION]);
  });

  it("streams the message keys of the no-event state for 404 EVENT_NOT_FOUND and the error state otherwise", async () => {
    getEventsByRegionCurrent.mockResolvedValueOnce({
      error: { error: { code: "EVENT_NOT_FOUND", message: "current event not found" } },
      response: { status: 404 }
    });

    const noEvent = await loadHomepageRegionData("en");

    expect(noEvent.card).toMatchObject({
      event: null,
      error: null,
      noEventMessage: "homeEventNoneRunning"
    });

    getEventsByRegionCurrent.mockResolvedValueOnce({
      error: { error: { code: "INTERNAL" } },
      response: { status: 500 }
    });

    const failed = await loadHomepageRegionData("en");

    expect(failed.card).toMatchObject({
      event: null,
      error: "homeEventDataUnavailable",
      noEventMessage: null
    });
  });

  it("streams the request-failed key when the current event request rejects", async () => {
    getEventsByRegionCurrent.mockRejectedValueOnce(new Error("network failure"));

    const regionData = await loadHomepageRegionData("?region=en");

    expect(regionData.card).toMatchObject({ error: "homeEventDataRequestFailed" });
  });

  it("returns no translated text for the page to show", async () => {
    const result = await load({
      cookies: { get: () => "ja-JP" },
      fetch: vi.fn(),
      url: new URL("https://viewer.example/"),
      locals: {}
    } as unknown as Parameters<typeof load>[0]);

    expect(result).not.toHaveProperty("currentEventLoadFailedMessage");
  });

  it("adds the bonus attribute and cover character to the streamed initial event card", async () => {
    getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 9, name: "Event" } });
    getEventsByRegionById.mockResolvedValueOnce({
      data: {
        id: 9,
        name: "Event",
        bannerGameCharacter: { gameCharacterId: 1, firstName: "Hoshino", givenName: "Ichika" }
      }
    });
    getEventsByRegionByIdBonuses.mockResolvedValueOnce({
      data: { eventDeckBonuses: [{ cardAttr: "cool" }, { cardAttr: "cool" }] }
    });

    const regionData = await loadHomepageRegionData("?region=en");

    expect(regionData.card).toMatchObject({
      region: "en",
      event: {
        id: "9",
        bonusAttr: "cool",
        bannerGameCharacter: { id: 1, firstName: "Hoshino", givenName: "Ichika" }
      }
    });
    expect(getEventsByRegionById).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "en", id: "9" },
      signal: expect.any(AbortSignal)
    });
  });

  it("keeps versions empty when the versions request fails", async () => {
    getVersions.mockResolvedValueOnce({ error: { status: 503 } });
    expect((await loadHomepagePage()).versionsByRegion).toEqual({});

    getVersions.mockRejectedValueOnce(new Error("versions unavailable"));
    expect((await loadHomepagePage()).versionsByRegion).toEqual({});
  });
});

describe("homepage page cache", () => {
  const filledList = { data: { items: [{ id: 1, title: "Item", name: "Item" }] } };

  beforeEach(() => {
    privateEnv.PAGE_CACHE = "true";
    getCardsByRegionList.mockReset().mockResolvedValue(filledList);
    getMusicsByRegionList.mockReset().mockResolvedValue(filledList);
    getGachasByRegionList.mockReset().mockResolvedValue({
      data: { items: [{ id: 1, name: "Gacha", startAt: 0, endAt: 0 }] }
    });
    getEventsByRegionCurrent.mockReset().mockResolvedValue({ data: null });
    getVersions.mockReset().mockResolvedValue({ data: {} });
    getMasterApiBaseUrl.mockReset().mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockReset().mockResolvedValue([{ unit: "idol", unitName: "MMJ" }]);
    toUnitProfileMap.mockReset().mockReturnValue({ idol: "MMJ" });
    loadGameNews.mockReset().mockResolvedValue({ status: "empty" });
  });
  afterEach(() => {
    privateEnv.PAGE_CACHE = "";
    vi.useRealTimers();
  });
  // The `locals` `handle` gives a browser's document request under the current switch.
  const documentLocals = (): App.Locals => ({
    pageCacheEligible: privateEnv.PAGE_CACHE === "true"
  });
  const withCurrentEvent = () =>
    getEventsByRegionCurrent.mockResolvedValue({ data: { id: 9, name: "Event" } });

  it("leaves a current event without deck bonuses (404) cacheable", async () => {
    withCurrentEvent();
    getEventsByRegionById.mockReset().mockResolvedValue({ data: {} });
    getEventsByRegionByIdBonuses
      .mockReset()
      .mockResolvedValue({ error: { message: "not found" }, response: { status: 404 } });
    const locals = documentLocals();
    await loadHomepageRegionData("", undefined, locals);
    expect(locals.pageCache).toBeUndefined();
  });

  it("keeps the page out of the cache when the deck bonuses failed", async () => {
    withCurrentEvent();
    getEventsByRegionById.mockReset().mockResolvedValue({ data: {} });
    getEventsByRegionByIdBonuses
      .mockReset()
      .mockResolvedValue({ error: { message: "down" }, response: { status: 503 } });
    const locals = documentLocals();
    await loadHomepageRegionData("", undefined, locals);
    expect(locals.pageCache).toBe("skip");
  });

  it.each([
    ["a document the edge may cache waits up to the hold", "true", 2000, 9, undefined],
    ["a request the edge does not cache keeps the 800 ms budget", "", 2000, null, undefined]
  ])("%s for the stage extras", async (_name, pageCache, delayMs, characterId, mark) => {
    privateEnv.PAGE_CACHE = pageCache;
    vi.useFakeTimers();
    withCurrentEvent();
    getEventsByRegionById.mockReset().mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                data: {
                  id: 9,
                  name: "Event",
                  bannerGameCharacter: { gameCharacterId: 9, firstName: "A", givenName: "B" }
                }
              }),
            delayMs
          )
        )
    );
    getEventsByRegionByIdBonuses.mockReset().mockResolvedValue({ data: {} });
    const locals = documentLocals();
    const loaded = loadHomepageRegionData("", undefined, locals);
    await vi.advanceTimersByTimeAsync(delayMs);
    const { card } = await loaded;
    expect(
      (card as unknown as { event: { bannerGameCharacter: { id: number } | null } }).event
        .bannerGameCharacter?.id ?? null
    ).toBe(characterId);
    expect(locals.pageCache).toBe(mark);
  });

  it("leaves a page whose data all loaded cacheable", async () => {
    const locals = documentLocals();
    await loadHomepageRegionData("", undefined, locals);
    expect(locals.pageCache).toBeUndefined();
  });

  it.each([
    ["the event request failed", () => getEventsByRegionCurrent.mockRejectedValue(new Error("x"))],
    ["the news failed", () => loadGameNews.mockRejectedValue(new Error("x"))],
    [
      "the latest data is empty",
      () => {
        getCardsByRegionList.mockResolvedValue({ data: { items: [] } });
        getMusicsByRegionList.mockResolvedValue({ data: { items: [] } });
      }
    ],
    ["the versions failed", () => getVersions.mockResolvedValue({ error: { status: 503 } })],
    [
      "a list of the latest data is empty",
      () => getGachasByRegionList.mockResolvedValue({ data: { items: [] } })
    ],
    [
      "the news source is unavailable",
      () => loadGameNews.mockResolvedValue({ status: "unavailable" })
    ],
    ["the unit names failed", () => toUnitProfileMap.mockReturnValue({})]
  ])("keeps the page out of the cache when %s", async (_name, fail) => {
    fail();
    const locals = documentLocals();
    await loadHomepageRegionData("", undefined, locals);
    expect(locals.pageCache).toBe("skip");
  });

  it("marks nothing while the switch is off", async () => {
    privateEnv.PAGE_CACHE = "";
    loadGameNews.mockRejectedValue(new Error("x"));
    const locals = documentLocals();
    await loadHomepageRegionData("", undefined, locals);
    expect(locals.pageCache).toBeUndefined();
  });
});
