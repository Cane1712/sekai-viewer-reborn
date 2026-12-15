import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadEventCatalogue: vi.fn(),
  loadCardIndex: vi.fn(),
  fetchRawMasterTable: vi.fn(),
  getRawMasterTableUrl: vi.fn(),
  getEventsByRegionByIdHonorBonuses: vi.fn(),
  getEventsByRegionByIdRewards: vi.fn(),
  getWorldBloomsByRegionList: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getEventsByRegionByIdHonorBonuses: mocks.getEventsByRegionByIdHonorBonuses,
  getEventsByRegionByIdRewards: mocks.getEventsByRegionByIdRewards,
  getWorldBloomsByRegionList: mocks.getWorldBloomsByRegionList
}));

vi.mock("./event-catalogue.js", () => ({ loadEventCatalogue: mocks.loadEventCatalogue }));
vi.mock("./gacha-card-index.js", () => ({ loadCardIndex: mocks.loadCardIndex }));
vi.mock("./master-db-raw.js", () => ({
  fetchRawMasterTable: mocks.fetchRawMasterTable,
  getRawMasterTableUrl: mocks.getRawMasterTableUrl,
  isRawMasterRegion: (region: string) => region === "jp"
}));

import {
  fetchCheerfulCarnival,
  fetchEventBoostCards,
  fetchEventRankingRewards,
  fetchEventTimes,
  fetchHonorBonusLeaders,
  fetchWorldBloomChapters,
  parseChapterRewardBoxes,
  parseEventTimes,
  parseRankingRewards,
  toRewardDetail
} from "./event-detail-extras";

const NOW = Date.UTC(2026, 0, 10);
const DAY = 86_400_000;

const card = (id: number, releaseAt: number) => ({
  id,
  characterId: 1,
  attr: "cool",
  rarityType: "rarity_4",
  supportUnit: null,
  releaseAt,
  assetbundleName: `res${id}`,
  prefix: `Card ${id}`,
  initialSpecialTrainingStatus: null
});

const tables: Record<string, unknown[] | null> = {};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.loadEventCatalogue.mockResolvedValue({
    events: [{ id: 200, aggregateAt: NOW + 5 * DAY }],
    characterUnits: new Map([[1, { id: 1, gameCharacterId: 1, unit: "light_sound" }]])
  });
  mocks.loadCardIndex.mockResolvedValue(
    new Map([
      [1, card(1, NOW - DAY)],
      [2, card(2, NOW + DAY)]
    ])
  );
  tables.eventDeckBonuses = [
    { eventId: 200, gameCharacterUnitId: 1, cardAttr: "cool", bonusRate: 50 }
  ];
  tables.eventCards = [];
  mocks.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
    table in tables ? tables[table] : null
  );
});

const cardIds = (result: Awaited<ReturnType<typeof fetchEventBoostCards>>) =>
  result.status === "ok" ? result.cards.map((entry) => entry.cardId).sort() : result.status;

describe("event boost cards", () => {
  it("lists only cards out by now without spoilers, and every card by the event's end with", async () => {
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toEqual([
      1
    ]);
    expect(mocks.loadCardIndex).toHaveBeenLastCalledWith("https://api.test", "jp", false);
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, true, NOW))).toEqual([
      1, 2
    ]);
    expect(mocks.loadCardIndex).toHaveBeenLastCalledWith("https://api.test", "jp", true);
  });

  it("tells a missing event from an unreadable source", async () => {
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 999, false, NOW))).toBe(
      "missing"
    );
    tables.eventDeckBonuses = null;
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toBe(
      "unavailable"
    );
    tables.eventDeckBonuses = [];
    tables.eventCards = null;
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toBe(
      "unavailable"
    );
  });

  it("answers an empty list for an event no card boosts", async () => {
    tables.eventDeckBonuses = [];
    expect(cardIds(await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW))).toEqual(
      []
    );
  });
});

describe("boost card bonuses", () => {
  it("passes deck bonus and event card rates of the event to each listed card", async () => {
    tables.eventDeckBonuses = [
      { eventId: 200, gameCharacterUnitId: 1, cardAttr: "cool", bonusRate: 50 },
      { eventId: 201, gameCharacterUnitId: 1, cardAttr: "cool", bonusRate: 500 }
    ];
    tables.eventCards = [
      { eventId: 200, cardId: 1, bonusRate: 20 },
      { eventId: 201, cardId: 1, bonusRate: 999 },
      { eventId: 200, cardId: "1", bonusRate: 999 },
      { eventId: 200, cardId: 1, bonusRate: null }
    ];
    const result = await fetchEventBoostCards("https://api.test", "jp", 200, false, NOW);
    expect(result).toEqual({
      status: "ok",
      cards: [
        expect.objectContaining({
          cardId: 1,
          characterId: 1,
          attr: "cool",
          assetBundleName: "res1",
          title: "Card 1"
        })
      ]
    });
    const [entry] = result.status === "ok" ? result.cards : [];
    expect(entry?.maxBonus).toBeGreaterThan(entry?.minBonus ?? Infinity);
  });

  it("answers no cards in a region without raw master data", async () => {
    expect(await fetchEventBoostCards("https://api.test", "tw", 200, false, NOW)).toEqual({
      status: "ok",
      cards: []
    });
    expect(mocks.loadEventCatalogue).not.toHaveBeenCalled();
  });

  it("is unavailable when the character units are not known", async () => {
    mocks.loadEventCatalogue.mockResolvedValue({
      events: [{ id: 200, aggregateAt: null }],
      characterUnits: new Map()
    });
    expect(await fetchEventBoostCards("https://api.test", "jp", 200, true, NOW)).toEqual({
      status: "unavailable"
    });
  });
});

describe("reward details", () => {
  it("reads the resource fields and ignores values of the wrong type", () => {
    expect(
      toRewardDetail({
        resourceType: "material",
        resourceId: 12,
        resourceQuantity: Number.NaN,
        resourceLevel: "3",
        resourceRarity: "",
        resourceName: "Gem",
        resourceAssetbundleName: "gem"
      })
    ).toEqual({
      resourceType: "material",
      resourceId: 12,
      resourceQuantity: null,
      resourceLevel: null,
      resourceRarity: null,
      resourceName: "Gem",
      resourceAssetbundleName: "gem"
    });
  });

  it("falls back to the honor's rarity, name and asset bundle", () => {
    expect(
      toRewardDetail({
        resourceType: "honor",
        honor: { honorRarity: "high", name: "Top 100", assetbundleName: "honor_100" }
      })
    ).toEqual(
      expect.objectContaining({
        resourceRarity: "high",
        resourceName: "Top 100",
        resourceAssetbundleName: "honor_100"
      })
    );
    expect(toRewardDetail({ honor: ["not", "an", "object"] }).resourceName).toBeNull();
  });
});

describe("event times", () => {
  const times = {
    startAt: 1,
    aggregateAt: 2,
    closedAt: 3,
    rankingAnnounceAt: 4,
    distributionStartAt: 5
  };

  it("reads the times from a detail payload's event or from a bare event row", () => {
    expect(parseEventTimes({ event: times })).toEqual(times);
    expect(parseEventTimes(times)).toEqual(times);
  });

  it("answers null times for a payload that is not an object", () => {
    expect(parseEventTimes(null)).toEqual({
      startAt: null,
      aggregateAt: null,
      closedAt: null,
      rankingAnnounceAt: null,
      distributionStartAt: null
    });
    expect(parseEventTimes([times]).startAt).toBeNull();
  });

  it("finds the event's row in the raw events table", async () => {
    tables.events = [{ id: 199 }, { id: 200, ...times, startAt: "x" }];
    expect(await fetchEventTimes("jp", 200)).toEqual({ ...times, startAt: null });
    expect(mocks.fetchRawMasterTable).toHaveBeenCalledWith("jp", "events");
  });

  it("answers null for an unknown event, a missing table or a region without raw data", async () => {
    tables.events = [{ id: 199 }];
    expect(await fetchEventTimes("jp", 200)).toBeNull();
    delete tables.events;
    expect(await fetchEventTimes("jp", 200)).toBeNull();
    expect(await fetchEventTimes("tw", 200)).toBeNull();
    expect(mocks.fetchRawMasterTable).toHaveBeenCalledTimes(2);
  });
});

describe("honor bonus leaders", () => {
  it("reads the leader of each title bonus from a list payload", async () => {
    mocks.getEventsByRegionByIdHonorBonuses.mockResolvedValue({
      data: [
        { honorId: 1, leaderGameCharacterId: 21 },
        { honorId: 2, leaderGameCharacterId: 0 },
        { honorId: 3 },
        { leaderGameCharacterId: 5 },
        "not a row"
      ]
    });
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toEqual([
      { honorId: 1, leaderGameCharacterId: 21 },
      { honorId: 2, leaderGameCharacterId: null },
      { honorId: 3, leaderGameCharacterId: null }
    ]);
    expect(mocks.getEventsByRegionByIdHonorBonuses).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      path: { region: "jp", id: "200" }
    });
  });

  it("reads the bonuses from an items or eventHonorBonuses envelope", async () => {
    mocks.getEventsByRegionByIdHonorBonuses.mockResolvedValueOnce({
      data: { items: [{ honorId: 4, leaderGameCharacterId: 2 }] }
    });
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toEqual([
      { honorId: 4, leaderGameCharacterId: 2 }
    ]);
    mocks.getEventsByRegionByIdHonorBonuses.mockResolvedValueOnce({
      data: { eventHonorBonuses: [{ honorId: 5, leaderGameCharacterId: 3 }] }
    });
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toEqual([
      { honorId: 5, leaderGameCharacterId: 3 }
    ]);
    mocks.getEventsByRegionByIdHonorBonuses.mockResolvedValueOnce({ data: null });
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toEqual([]);
  });

  it("answers null when the API errors or throws", async () => {
    mocks.getEventsByRegionByIdHonorBonuses.mockResolvedValueOnce({ error: { status: 500 } });
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toBeNull();
    mocks.getEventsByRegionByIdHonorBonuses.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchHonorBonusLeaders("https://api.test", "jp", "200")).toBeNull();
  });
});

describe("ranking rewards", () => {
  const detail = (seq: number, resourceId: number) => ({
    seq,
    resourceType: "material",
    resourceId,
    resourceQuantity: 1
  });

  it("takes the first reward of each range by seq and orders its details by seq", () => {
    expect(
      parseRankingRewards({
        items: [
          {
            id: 1,
            fromRank: 1,
            toRank: 1,
            eventRankingRewards: [
              { seq: 2, resourceBox: { details: [detail(1, 99)] } },
              { seq: 1, resourceBox: { details: [detail(2, 20), detail(1, 10)] } }
            ]
          },
          { fromRank: 2, toRank: 2 },
          { id: 3, eventRankingRewards: [{ seq: 1 }] }
        ]
      })
    ).toEqual([
      {
        id: 1,
        fromRank: 1,
        toRank: 1,
        details: [
          expect.objectContaining({ resourceId: 10 }),
          expect.objectContaining({ resourceId: 20 })
        ]
      },
      { id: 3, fromRank: null, toRank: null, details: [] }
    ]);
  });

  it("answers no ranges for a payload without items", () => {
    expect(parseRankingRewards(null)).toEqual([]);
    expect(parseRankingRewards({ items: "none" })).toEqual([]);
  });

  it("sorts fetched ranges by their first rank, then by id", async () => {
    mocks.getEventsByRegionByIdRewards.mockResolvedValue({
      data: {
        items: [
          { id: 3, fromRank: 11, toRank: 20 },
          { id: 2, fromRank: 1, toRank: 10 },
          { id: 1, fromRank: 1, toRank: 10 },
          { id: 4 }
        ]
      }
    });
    const ranges = await fetchEventRankingRewards("https://api.test", "jp", "200");
    expect(ranges?.map((range) => range.id)).toEqual([4, 1, 2, 3]);
    expect(mocks.getEventsByRegionByIdRewards).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      path: { region: "jp", id: "200" }
    });
  });

  it("answers null when the rewards API errors or throws", async () => {
    mocks.getEventsByRegionByIdRewards.mockResolvedValueOnce({ error: "not found" });
    expect(await fetchEventRankingRewards("https://api.test", "jp", "200")).toBeNull();
    mocks.getEventsByRegionByIdRewards.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchEventRankingRewards("https://api.test", "jp", "200")).toBeNull();
  });
});

describe("cheerful carnival", () => {
  beforeEach(() => {
    tables.cheerfulCarnivalSummaries = [
      { id: 7, eventId: 200, theme: "Cats or dogs", midtermAnnounce1At: 10, midtermAnnounce2At: 20 }
    ];
    tables.cheerfulCarnivalTeams = [
      { id: 2, eventId: 200, seq: 2, teamName: "Dogs", assetbundleName: "team_dogs" },
      { id: 1, eventId: 200, seq: 1, teamName: "Cats", assetbundleName: "" },
      { id: 9, eventId: 201, seq: 1, teamName: "Other" },
      { eventId: 200, seq: 3, teamName: "No id" }
    ];
  });

  it("answers the event's theme and its teams in seq order", async () => {
    expect(await fetchCheerfulCarnival("jp", 200)).toEqual({
      summaryId: 7,
      theme: "Cats or dogs",
      midtermAnnounce1At: 10,
      midtermAnnounce2At: 20,
      teams: [
        { id: 1, teamName: "Cats", assetbundleName: null },
        { id: 2, teamName: "Dogs", assetbundleName: "team_dogs" }
      ]
    });
  });

  it("answers null without a summary or with fewer than two teams", async () => {
    expect(await fetchCheerfulCarnival("jp", 201)).toBeNull();
    tables.cheerfulCarnivalSummaries = [{ id: 8, eventId: 201 }];
    expect(await fetchCheerfulCarnival("jp", 201)).toBeNull();
    tables.cheerfulCarnivalTeams = null;
    expect(await fetchCheerfulCarnival("jp", 201)).toBeNull();
  });

  it("answers null in a region without raw master data", async () => {
    expect(await fetchCheerfulCarnival("tw", 200)).toBeNull();
    expect(mocks.fetchRawMasterTable).not.toHaveBeenCalled();
  });
});

const chapterBox = (id: number, purpose: string, details: unknown[]) => ({
  id,
  resourceBoxPurpose: purpose,
  details
});

describe("chapter reward boxes", () => {
  it("keeps only World Link chapter ranking boxes, with details in seq order", () => {
    const index = parseChapterRewardBoxes(
      JSON.stringify([
        chapterBox(1, "world_bloom_chapter_ranking_reward", [
          { seq: 2, resourceType: "honor", resourceId: 20 },
          { seq: 1, resourceType: "material", resourceId: 10 }
        ]),
        chapterBox(2, "event_ranking_reward", [{ seq: 1, resourceId: 30 }]),
        { resourceBoxPurpose: "world_bloom_chapter_ranking_reward", details: [] }
      ])
    );
    expect([...index.keys()]).toEqual([1]);
    expect(index.get(1)?.map((entry) => entry.resourceId)).toEqual([10, 20]);
  });

  it("answers an empty index for a table that is not a list", () => {
    expect(parseChapterRewardBoxes("{}").size).toBe(0);
  });
});

describe("World Link chapters", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    mocks.getRawMasterTableUrl.mockReturnValue("https://raw.test/resourceBoxes.json");
    mocks.getWorldBloomsByRegionList.mockResolvedValue({
      data: {
        items: [
          { eventId: 200, chapterNo: 2, gameCharacterId: 22, chapterStartAt: 30 },
          {
            eventId: 200,
            chapterNo: 1,
            gameCharacterId: 21,
            chapterStartAt: 10,
            aggregateAt: 15,
            chapterEndAt: 20
          },
          { eventId: 200, gameCharacterId: 23 },
          { eventId: 201, chapterNo: 1, gameCharacterId: 21 }
        ]
      }
    });
    tables.worldBloomChapterRankingRewardRanges = [
      { id: 2, eventId: 200, gameCharacterId: 21, fromRank: 11, toRank: 100, resourceBoxId: 2 },
      { id: 1, eventId: 200, gameCharacterId: 21, fromRank: 1, toRank: 10, resourceBoxId: 1 },
      { id: 3, eventId: 200, gameCharacterId: 22, fromRank: 1, toRank: 10 },
      { eventId: 200, gameCharacterId: 22, fromRank: 11 },
      { id: 4, eventId: 201, gameCharacterId: 21, fromRank: 1, resourceBoxId: 1 }
    ];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const boxesResponse = () =>
    new Response(
      JSON.stringify([
        chapterBox(1, "world_bloom_chapter_ranking_reward", [{ seq: 1, resourceId: 10 }])
      ])
    );

  it("answers null and retries the reward boxes after a failed table read", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const chapters = await fetchWorldBloomChapters("https://api.test", "jp", 200);
    expect(chapters?.[0]?.rankings.map((range) => range.details)).toEqual([[], []]);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    await fetchWorldBloomChapters("https://api.test", "jp", 200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("lists the event's chapters in order with their rankings and cached reward boxes", async () => {
    fetchMock.mockResolvedValue(boxesResponse());
    const chapters = await fetchWorldBloomChapters("https://api.test/", "jp", 200);
    expect(mocks.getWorldBloomsByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({ baseUrl: "https://api.test/api/v1", path: { region: "jp" } })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://raw.test/resourceBoxes.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(chapters).toEqual([
      {
        chapterNo: 1,
        gameCharacterId: 21,
        chapterStartAt: 10,
        aggregateAt: 15,
        chapterEndAt: 20,
        rankings: [
          {
            id: 1,
            fromRank: 1,
            toRank: 10,
            details: [expect.objectContaining({ resourceId: 10 })]
          },
          { id: 2, fromRank: 11, toRank: 100, details: [] }
        ]
      },
      {
        chapterNo: 2,
        gameCharacterId: 22,
        chapterStartAt: 30,
        aggregateAt: null,
        chapterEndAt: null,
        rankings: [{ id: 3, fromRank: 1, toRank: 10, details: [] }]
      }
    ]);
    await fetchWorldBloomChapters("https://api.test", "jp", 200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("answers chapters without rankings in a region without raw master data", async () => {
    const chapters = await fetchWorldBloomChapters("https://api.test", "tw", 200);
    expect(chapters?.map((chapter) => [chapter.chapterNo, chapter.rankings])).toEqual([
      [1, []],
      [2, []]
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.fetchRawMasterTable).not.toHaveBeenCalled();
  });

  it("answers an empty list for an event that is not a World Link", async () => {
    expect(await fetchWorldBloomChapters("https://api.test", "jp", 999)).toEqual([]);
    expect(mocks.fetchRawMasterTable).not.toHaveBeenCalled();
  });

  it("answers null when the World Link list cannot be read", async () => {
    mocks.getWorldBloomsByRegionList.mockResolvedValueOnce({ error: "boom" });
    expect(await fetchWorldBloomChapters("https://api.test", "jp", 200)).toBeNull();
    mocks.getWorldBloomsByRegionList.mockResolvedValueOnce({ data: undefined });
    expect(await fetchWorldBloomChapters("https://api.test", "jp", 200)).toBeNull();
    mocks.getWorldBloomsByRegionList.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchWorldBloomChapters("https://api.test", "jp", 200)).toBeNull();
  });
});
