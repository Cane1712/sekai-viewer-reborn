import {
  MasterApiError,
  type EventSummary,
  type MasterApi,
  type Query
} from "@platform/sekai-domain";
import { describe, expect, it, vi } from "vitest";
import {
  loadEventDetail,
  loadEventRanking,
  loadRankingGraph,
  speedBaseTime,
  toRankingSnapshot,
  toSnapshotTimes,
  withSpeed
} from "./events.js";

vi.mock("$app/env/private", () => ({ SEKAI_API_BASE_URL: "https://ranking.test/api/" }));

const HOUR = 3_600_000;
const T0 = Date.parse("2026-12-16T12:00:00.000Z");
const iso = (at: number): string => new Date(at).toISOString();

const row = (rank: number, score: number, at = T0, extra: Record<string, unknown> = {}) => ({
  eventId: 229,
  timestamp: iso(at),
  rank,
  score: String(score),
  userName: `Player ${rank}`,
  userCard: { cardId: 100 + rank, defaultImage: rank === 1 ? "special_training" : "original" },
  ...extra
});

const event = (overrides: Partial<EventSummary> = {}): EventSummary => ({
  id: 229,
  name: "Event",
  eventType: "marathon",
  unit: null,
  assetBundleName: null,
  bannerCharacterId: null,
  startAt: T0 - 48 * HOUR,
  aggregateAt: T0 + 48 * HOUR,
  rankingAnnounceAt: null,
  closedAt: T0 + 50 * HOUR,
  ...overrides
});

describe("toRankingSnapshot", () => {
  it("reads the live payload by rank, with the leader card", () => {
    const snapshot = toRankingSnapshot(
      {
        status: "success",
        data: { eventRankings: [row(200, 10), row(2, 90), row(1, 100), row(1, 99)] }
      },
      229
    );
    expect(snapshot?.at).toBe(T0);
    expect(snapshot?.tiers.map((tier) => tier.rank)).toEqual([1, 2, 200]);
    expect(snapshot?.tiers[0]).toEqual({
      rank: 1,
      score: 100,
      speed: null,
      name: "Player 1",
      card: { id: 101, trained: true, assetBundleName: null, attr: null, rarity: null }
    });
    expect(snapshot?.tiers[1]?.card).toMatchObject({ id: 102, trained: false });
  });

  it("keeps only the event's rows of the latest time", () => {
    const snapshot = toRankingSnapshot(
      {
        status: "success",
        data: [row(1, 50, T0 - HOUR), row(1, 100), row(2, 90, T0, { eventId: 228 })]
      },
      229
    );
    expect(snapshot?.tiers.map((tier) => [tier.rank, tier.score])).toEqual([[1, 100]]);
  });

  it("is null without rows", () => {
    expect(toRankingSnapshot({ status: "success", data: { eventRankings: [] } }, 229)).toBeNull();
    expect(toRankingSnapshot(null, 229)).toBeNull();
  });
});

describe("snapshot times and speed", () => {
  const times = toSnapshotTimes({
    status: "success",
    data: [iso(T0), iso(T0 - HOUR), iso(T0 - HOUR), iso(T0 - 30 * 60_000), "bad"]
  });

  it("lists each time once, oldest first, with its raw string", () => {
    expect(times.map((time) => time.at)).toEqual([T0 - HOUR, T0 - 30 * 60_000, T0]);
    expect(times[0]?.raw).toBe(iso(T0 - HOUR));
  });

  it("measures from the snapshot nearest an hour back, at least 30 minutes", () => {
    expect(speedBaseTime(times, T0)?.at).toBe(T0 - HOUR);
    expect(speedBaseTime(times, T0 - 40 * 60_000)).toBeNull();
  });

  it("gives each rank its points per hour", () => {
    const latest = toRankingSnapshot([row(1, 3000), row(2, 1000)], 229);
    const earlier = toRankingSnapshot([row(1, 1000, T0 - 2 * HOUR)], 229);
    if (!latest || !earlier) throw new Error("no snapshot");
    expect(withSpeed(latest, earlier).map((tier) => tier.speed)).toEqual([1000, null]);
  });
});

/** A fake sekai-api: answers by path, records the URLs asked. */
const fakeFetch = (routes: Record<string, unknown>) => {
  const urls: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(`${url.pathname}${url.search}`);
    const key = url.searchParams.has("timestamp")
      ? `${url.pathname}@${url.searchParams.get("timestamp")}`
      : url.pathname;
    return key in routes ? Response.json(routes[key]) : new Response("", { status: 404 });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, urls };
};

/** A fake master API with the card batch endpoint; records the IDs asked. */
const fakeApi = (fail = false) => {
  const asked: string[] = [];
  const api: MasterApi = {
    get: (path, query = {}) => {
      asked.push(`${path}?${String(query.ids)}`);
      if (fail) return Promise.reject(new Error("offline"));
      const items = String(query.ids)
        .split(",")
        .map((id) => ({
          id: Number(id),
          assetbundleName: `res001_no${id}`,
          attr: "cute",
          rarityType: "rarity_4"
        }));
      return Promise.resolve({ items });
    }
  };
  return { api, asked };
};

describe("loadEventRanking", () => {
  it("takes a running event's places from /event/live and its speed from an hour before", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000), row(200, 900)] } },
      "/event/229/rankings/time": { status: "success", data: [iso(T0 - HOUR), iso(T0)] },
      [`/event/229/rankings@${iso(T0 - HOUR)}`]: {
        status: "success",
        data: { eventRankings: [row(1, 4000, T0 - HOUR), row(200, 800, T0 - HOUR)] }
      }
    });
    const { api, asked } = fakeApi();
    const ranking = await loadEventRanking(fetch, api, "jp", event(), T0);
    expect(ranking).toMatchObject({
      status: "available",
      updatedAt: T0,
      tiers: [
        {
          rank: 1,
          score: 5000,
          speed: 1000,
          card: { id: 101, trained: true, assetBundleName: "res001_no101", rarity: "rarity_4" }
        },
        { rank: 200, score: 900, speed: 100, card: { id: 300, assetBundleName: null } }
      ]
    });
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe("/event/live?region=jp");
    // Only the top 100's cards, in one batch.
    expect(asked).toEqual(["cards/jp/batch?101"]);
  });

  it("answers unchanged when the live snapshot is no newer than `after`", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000)] } }
    });
    const { api, asked } = fakeApi();
    expect(await loadEventRanking(fetch, api, "jp", event(), T0, T0)).toEqual({
      status: "unchanged"
    });
    expect(urls).toEqual(["/event/live?region=jp"]);
    expect(asked).toEqual([]);
  });

  it("reads the rest when the live snapshot is newer than `after`", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000)] } },
      "/event/229/rankings/time": { status: "success", data: [iso(T0)] }
    });
    const ranking = await loadEventRanking(fetch, fakeApi().api, "jp", event(), T0, T0 - 1);
    expect(ranking).toMatchObject({ status: "available", updatedAt: T0 });
    expect(urls).toEqual(["/event/live?region=jp", "/event/229/rankings/time?region=jp"]);
  });

  it("takes an ended event's final snapshot, without speed", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/229/rankings/time": { status: "success", data: [iso(T0 - HOUR), iso(T0)] },
      [`/event/229/rankings@${iso(T0)}`]: {
        status: "success",
        data: { eventRankings: [row(1, 5000)] }
      }
    });
    const ranking = await loadEventRanking(
      fetch,
      fakeApi(true).api,
      "jp",
      event({ aggregateAt: T0 }),
      T0 + HOUR
    );
    // The card art is left out when the master API fails.
    expect(ranking).toMatchObject({
      status: "available",
      tiers: [{ rank: 1, speed: null, card: { id: 101, assetBundleName: null } }]
    });
    expect(urls).toEqual([
      "/event/229/rankings/time?region=jp",
      `/event/229/rankings?region=jp&timestamp=${encodeURIComponent(iso(T0))}&limit=200`
    ]);
  });

  it("falls back to the snapshots when /event/live shows another event", async () => {
    const { fetch } = fakeFetch({
      "/event/live": {
        status: "success",
        data: { eventRankings: [row(1, 1, T0, { eventId: 230 })] }
      },
      "/event/229/rankings/time": { status: "success", data: [iso(T0)] },
      [`/event/229/rankings@${iso(T0)}`]: { status: "success", data: [row(1, 7)] }
    });
    const ranking = await loadEventRanking(fetch, fakeApi().api, "jp", event(), T0);
    expect(ranking).toMatchObject({ status: "available", tiers: [{ rank: 1, score: 7 }] });
  });

  it("is unavailable when sekai-api fails, for upcoming events and other regions", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof globalThis.fetch;
    const { api } = fakeApi();
    const unavailable = { status: "unavailable" };
    expect(await loadEventRanking(failing, api, "jp", event(), T0)).toEqual(unavailable);
    expect(await loadEventRanking(failing, api, "jp", event({ startAt: T0 + HOUR }), T0)).toEqual(
      unavailable
    );
    expect(await loadEventRanking(failing, api, "cn", event(), T0)).toEqual(unavailable);
  });
});

describe("loadRankingGraph", () => {
  it("returns one rank's points, or null without any", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/229/rankings/graph": {
        status: "success",
        data: [row(10, 5, T0 - HOUR), row(10, 9)]
      }
    });
    expect(await loadRankingGraph(fetch, "jp", 229, 10)).toEqual([
      { at: T0 - HOUR, score: 5 },
      { at: T0, score: 9 }
    ]);
    expect(urls).toEqual(["/event/229/rankings/graph?region=jp&rank=10"]);
    expect(await loadRankingGraph(fakeFetch({}).fetch, "jp", 229, 10)).toBeNull();
  });
});

describe("loadEventDetail", () => {
  type Call = [string, Query | undefined];
  const unreachable = vi.fn(() => Promise.reject(new Error("offline"))) as unknown as typeof fetch;

  const eventDetail = {
    event: {
      id: 229,
      name: "Spark the Pulse",
      eventType: "marathon",
      unit: { unit: "street", unitName: "Vivid BAD SQUAD" },
      assetbundleName: "event_229",
      startAt: T0,
      aggregateAt: T0 + 10 * HOUR,
      closedAt: T0 + 11 * HOUR,
      virtualLive: { id: 326, name: "After live" }
    },
    bonuses: {
      eventDeckBonuses: [
        { gameCharacterId: 9, unit: "street", bonusRate: 25 },
        { gameCharacterId: 10, unit: "street", bonusRate: 25 },
        { gameCharacterId: 9, unit: "street", bonusRate: 50 },
        { cardAttr: "cool", bonusRate: 20 },
        { bonusRate: 1 }
      ],
      eventRarityBonusRates: [
        { cardRarityType: "rarity_4", masterRank: 0, bonusRate: 25 },
        { masterRank: 1, bonusRate: 5 }
      ]
    },
    cards: {
      items: [
        { cardId: 10, prefix: "Common", cardRarityType: "rarity_2", bonusRate: 25 },
        { cardId: 11, prefix: "Unboosted", cardRarityType: "rarity_4", bonusRate: 0 },
        { cardId: 12, prefix: "Featured", cardRarityType: "rarity_4", bonusRate: 50 },
        { prefix: "no card id" }
      ]
    },
    musics: {
      items: [
        { musicId: 5, title: "Song", assetbundleName: "jacket_5" },
        { title: "no id" },
        { musicId: 6 }
      ]
    },
    rewards: { summary: { totalRangeCount: 12 } }
  };

  const stories = {
    items: [
      { eventId: 1, outline: "Another event" },
      {
        eventId: 229,
        outline: "A story",
        eventStoryEpisodes: [
          { episodeNo: 2, title: "Two", scenarioId: "s2" },
          { episodeNo: 1, title: "One", scenarioId: "s1" },
          { title: "no number" }
        ]
      }
    ]
  };

  const fakeDetailApi = (answers: Record<string, unknown | (() => never)>) => {
    const calls: Call[] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        const answer = answers[path];
        if (answer === undefined) {
          return Promise.reject(new MasterApiError(path, 404, "Not found"));
        }
        return typeof answer === "function"
          ? (Promise.resolve().then(answer as () => never) as never)
          : Promise.resolve(answer as never);
      }
    };
    return { api, calls };
  };

  it("assembles the bonus, cards, songs, story, rewards and the gacha nearest the start", async () => {
    const { api, calls } = fakeDetailApi({
      "events/jp/229/detail": eventDetail,
      "eventStories/jp/list": stories,
      "cards/jp/12/gachas": {
        gachas: [
          { id: 1, name: "Far", startAt: T0 + 40 * HOUR },
          { id: 2, name: "Near", startAt: T0 + HOUR },
          { id: 3, name: "Undated" },
          { name: "no id", startAt: T0 }
        ]
      }
    });
    const data = await loadEventDetail(api, unreachable, "jp", 229);

    expect(calls.map(([path]) => path).sort()).toEqual([
      "cards/jp/12/gachas",
      "eventStories/jp/list",
      "events/jp/229/detail"
    ]);
    expect(calls.find(([path]) => path === "eventStories/jp/list")?.[1]).toEqual({ event_id: 229 });
    expect(data.region).toBe("jp");
    expect(data.event).toMatchObject({ id: 229, name: "Spark the Pulse", unit: "street" });
    expect(data.unitName).toBe("Vivid BAD SQUAD");
    expect(data.bonus.characters).toEqual([9, 10]);
    expect(data.bonus.attr).toBe("cool");
    expect(data.bonus.deck).toHaveLength(4);
    expect(data.bonus.rarity).toEqual([{ rarity: "rarity_4", masterRank: 0, rate: 25 }]);
    expect(data.cards.map((card) => card.cardId)).toEqual([10, 11, 12]);
    // A song without an ID is left out; one without a title keeps its ID.
    expect(data.songs).toEqual([
      { id: 5, title: "Song", assetBundleName: "jacket_5" },
      { id: 6, title: "", assetBundleName: null }
    ]);
    expect(data.gacha).toEqual({ id: 2, name: "Near", startAt: T0 + HOUR });
    expect(data.story).toEqual({
      outline: "A story",
      episodes: [
        { episodeNo: 1, title: "One", scenarioId: "s1" },
        { episodeNo: 2, title: "Two", scenarioId: "s2" }
      ]
    });
    expect(data.rewardTiers).toBe(12);
    expect(data.virtualLive).toEqual({ id: 326, name: "After live" });
    expect(data.loadedAt).toBeGreaterThan(0);
    // sekai-api cannot be reached, so the streamed ranking says so.
    await expect(data.ranking).resolves.toEqual({ status: "unavailable" });
  });

  it("goes without a gacha, story or virtual live when the event has none", async () => {
    const { api, calls } = fakeDetailApi({
      "events/jp/229/detail": {
        event: { id: 229, name: "Plain", virtualLive: { name: "no id" } },
        bonuses: null,
        cards: { items: [{ cardId: 10, cardRarityType: "rarity_4", bonusRate: 0 }] }
      },
      "eventStories/jp/list": () => {
        throw new MasterApiError("eventStories/jp/list", 503, "down");
      }
    });
    const data = await loadEventDetail(api, unreachable, "jp", 229);

    // No ★4 card adds a bonus, so no gacha is looked up.
    expect(calls.map(([path]) => path).sort()).toEqual([
      "eventStories/jp/list",
      "events/jp/229/detail"
    ]);
    expect(data.gacha).toBeNull();
    expect(data.story).toEqual({ outline: null, episodes: [] });
    expect(data.virtualLive).toBeNull();
    expect(data.unitName).toBeNull();
    expect(data.rewardTiers).toBeNull();
    expect(data.songs).toEqual([]);
    expect(data.bonus).toEqual({ characters: [], attr: null, deck: [], rarity: [] });
  });

  it("ignores a story of another event and a gacha list that cannot be read", async () => {
    const { api } = fakeDetailApi({
      "events/jp/229/detail": eventDetail,
      "eventStories/jp/list": { items: [{ eventId: 1, outline: "Another event" }] }
    });
    const data = await loadEventDetail(api, unreachable, "jp", 229);
    expect(data.story).toEqual({ outline: null, episodes: [] });
    expect(data.gacha).toBeNull();
  });

  it("keeps a gacha when the event has no start to measure from", async () => {
    const { api } = fakeDetailApi({
      "events/jp/229/detail": { ...eventDetail, event: { id: 229, name: "Undated" } },
      "eventStories/jp/list": { items: [] },
      "cards/jp/12/gachas": { gachas: [{ id: 7, name: "Only", startAt: T0 }] }
    });
    expect((await loadEventDetail(api, unreachable, "jp", 229)).gacha).toMatchObject({ id: 7 });
  });

  it("answers 404 for a body without an event", async () => {
    const { api } = fakeDetailApi({
      "events/jp/229/detail": { event: {} },
      "eventStories/jp/list": { items: [] }
    });
    await expect(loadEventDetail(api, unreachable, "jp", 229)).rejects.toMatchObject({
      status: 404
    });
  });
});
