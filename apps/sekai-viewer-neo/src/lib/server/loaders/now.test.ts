import { MasterApiError, type Json, type MasterApi } from "@platform/sekai-domain";
import { afterEach, describe, expect, it } from "vitest";
import { request, resetRequest } from "#lib/test/app-server.js";
import { loadNow } from "./now.js";

const DAY = 86_400_000;
const HOUR = 3_600_000;
// Saturday 2026-12-19 12:00 UTC: 21:00 in Tokyo, 04:00 in Los Angeles.
const NOW = Date.UTC(2026, 11, 19, 12);

afterEach(resetRequest);

type Call = { path: string; params: Json | undefined };

/** A fake API: answers by exact path; a path without an answer fails like an API error. */
const fakeApi = (answers: Record<string, Json | Error>) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, params) => {
      calls.push({ path, params: params as Json | undefined });
      const answer = answers[path];
      if (answer instanceof Error) return Promise.reject(answer);
      return answer ? Promise.resolve(answer) : Promise.reject(new MasterApiError(path, 404, "x"));
    }
  };
  return { api, calls };
};

const event = (
  id: number,
  startAt: number,
  aggregateAt: number | null,
  closedAt: number | null
) => ({
  id,
  name: `Event ${id}`,
  eventType: "marathon",
  startAt,
  aggregateAt,
  closedAt
});

const full: Record<string, Json> = {
  "events/jp/list": {
    items: [
      event(9, NOW - 20 * DAY, NOW - 10 * DAY, NOW - 10 * DAY + HOUR),
      event(10, NOW - 2 * DAY, NOW + 3 * DAY, NOW + 3 * DAY + HOUR),
      event(11, NOW + 10 * DAY, NOW + 15 * DAY, NOW + 16 * DAY),
      event(12, NOW + 8 * DAY, NOW + 9 * DAY, NOW + 9 * DAY),
      { name: "no id" }
    ]
  },
  "events/jp/10/bonuses": {
    eventDeckBonuses: [
      { gameCharacterId: 5, bonusRate: 25 },
      { cardAttr: "cute", bonusRate: 50 }
    ],
    eventRarityBonusRates: [{ cardRarityType: "rarity_4", masterRank: 0, bonusRate: 25 }]
  },
  "gachas/jp/list": {
    items: [
      {
        id: 1,
        name: "Now",
        assetbundleName: "ab_1",
        gachaType: "normal",
        startAt: NOW - DAY,
        endAt: NOW + DAY
      },
      { id: 2, name: "Soon", startAt: NOW + 2 * DAY, endAt: NOW + 9 * DAY },
      { id: 3, name: "Permanent", startAt: NOW - 100 * DAY, endAt: NOW + 100 * DAY },
      { id: 4, name: "No end", startAt: NOW },
      { id: 5, name: "Long gone", startAt: NOW - 30 * DAY, endAt: NOW - 20 * DAY },
      { id: 6, startAt: NOW - DAY, endAt: NOW + DAY }
    ]
  },
  "virtualLives/jp/list": {
    items: [
      {
        id: 20,
        name: "Live A",
        assetbundleName: "vl_a",
        startAt: NOW - 5 * DAY,
        endAt: NOW + 30 * DAY
      },
      { id: 21, name: "Live B", startAt: NOW - DAY, endAt: NOW + DAY },
      { id: 22, startAt: NOW - 3 * DAY, endAt: NOW + 3 * DAY },
      { id: 23, name: "Past", startAt: NOW - 90 * DAY, endAt: NOW - 60 * DAY },
      { name: "no id", startAt: NOW, endAt: NOW + DAY }
    ]
  },
  "virtualLives/jp/20/schedules": {
    items: [{ startAt: NOW - DAY }, { startAt: NOW + 2 * DAY }, { startAt: NOW + DAY }, {}]
  },
  "virtualLives/jp/22/schedules": { items: [{ startAt: NOW - 2 * DAY }] },
  "musics/jp/list": {
    items: [
      { id: 2, title: "Ahead", assetbundleName: "jk_2", publishedAt: NOW + DAY },
      { id: 1, title: "Out", assetbundleName: "jk_1", publishedAt: NOW - DAY },
      { title: "no id" }
    ]
  },
  "characterProfiles/jp/list": {
    items: [
      { characterId: 1, birthday: "2月10日" },
      { characterId: 2, birthday: "12月25日" },
      { characterId: 3, birthday: "2月1日" },
      { characterId: 4, birthday: "someday" },
      { birthday: "1月1日" }
    ]
  },
  "cards/jp/list": {
    items: [{ id: 300, releaseAt: NOW + DAY }, { id: 301, releaseAt: NOW - DAY }, { id: 302 }]
  }
};

const callTo = (calls: Call[], path: string): Call | undefined =>
  calls.find((call) => call.path === path);

describe("loadNow", () => {
  it("asks for the small list pages it needs, with no spoilers unless the URL says so", async () => {
    const { api, calls } = fakeApi(full);
    await loadNow(api, "jp", NOW);

    expect(callTo(calls, "events/jp/list")?.params).toEqual({
      page: 1,
      page_size: 8,
      spoiler: undefined,
      sort_by: "startAt",
      sort_order: "desc"
    });
    expect(callTo(calls, "gachas/jp/list")?.params).toEqual({
      page: 1,
      page_size: 30,
      spoiler: true,
      sort_by: "startAt",
      sort_order: "desc"
    });
    expect(callTo(calls, "virtualLives/jp/list")?.params).toMatchObject({
      page_size: 10,
      spoiler: true
    });
    expect(callTo(calls, "musics/jp/list")?.params).toEqual({
      page: 1,
      page_size: 10,
      spoiler: undefined,
      sort_by: "publishedAt",
      sort_order: "desc"
    });
    expect(callTo(calls, "characterProfiles/jp/list")?.params).toEqual({ page: 1, page_size: 30 });
    expect(callTo(calls, "cards/jp/list")?.params).toMatchObject({
      page_size: 16,
      sort_by: "releaseAt",
      sort_order: "desc"
    });
  });

  it("asks for unreleased events, songs and cards when the visitor chose to see them", async () => {
    request.url = new URL("http://localhost/?spoiler=1");
    const { api, calls } = fakeApi(full);
    await loadNow(api, "jp", NOW);

    expect(callTo(calls, "events/jp/list")?.params?.spoiler).toBe(true);
    expect(callTo(calls, "musics/jp/list")?.params?.spoiler).toBe(true);
    expect(callTo(calls, "cards/jp/list")?.params?.spoiler).toBe(true);
  });

  it("shows the running event as the hero, its bonus, and the next event ahead", async () => {
    const { api, calls } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);

    expect(data.region).toBe("jp");
    expect(data.now).toBe(NOW);
    expect(data.window).toEqual({ from: NOW - 4 * DAY, to: NOW + 6 * DAY });
    expect(data.current?.id).toBe(10);
    expect(data.latest).toBeNull();
    expect(data.next?.id).toBe(12);
    expect(data.upcomingEvents.map((item) => item.id)).toEqual([12, 11]);
    expect(callTo(calls, "events/jp/10/bonuses")).toBeDefined();
    expect(data.bonus.characters).toEqual([5]);
    expect(data.bonus.attr).toBe("cute");
    expect(data.bonus.deck).toHaveLength(2);
    expect(data.bonus.rarity).toEqual([{ rarity: "rarity_4", masterRank: 0, rate: 25 }]);
    // only events that overlap the week around today
    expect(data.timelineEvents.map((item) => item.id)).toEqual([10]);
  });

  it("falls back to the latest event that started when none is running", async () => {
    const answers = {
      ...full,
      "events/jp/list": {
        items: [
          event(9, NOW - 20 * DAY, NOW - 10 * DAY, NOW - 9 * DAY),
          event(11, NOW + DAY, null, null)
        ]
      },
      "events/jp/9/bonuses": {}
    };
    const { api, calls } = fakeApi(answers);
    const data = await loadNow(api, "jp", NOW);

    expect(data.current).toBeNull();
    expect(data.latest?.id).toBe(9);
    expect(data.next?.id).toBe(11);
    expect(callTo(calls, "events/jp/9/bonuses")).toBeDefined();
    expect(data.bonus).toEqual({ characters: [], attr: null, deck: [], rarity: [] });
  });

  it("keeps an event current while its ranking is tallied, and only then", async () => {
    const MINUTE = 60_000;
    const load = async (aggregateAt: number) => {
      const answers = {
        ...full,
        "events/jp/list": { items: [event(9, NOW - 20 * DAY, aggregateAt, NOW + DAY)] },
        "events/jp/9/bonuses": {}
      };
      return loadNow(fakeApi(answers).api, "jp", NOW);
    };

    expect((await load(NOW - 5 * MINUTE)).current?.id).toBe(9);
    const announced = await load(NOW - DAY);
    expect(announced.current).toBeNull();
    expect(announced.latest?.id).toBe(9);
  });

  it("has no hero, no bonus request and no next event without any events", async () => {
    const { api, calls } = fakeApi({ ...full, "events/jp/list": { items: [] } });
    const data = await loadNow(api, "jp", NOW);

    expect(data.current).toBeNull();
    expect(data.latest).toBeNull();
    expect(data.next).toBeNull();
    expect(calls.some((call) => call.path.endsWith("/bonuses"))).toBe(false);
  });

  it("keeps the short gachas, split into running now, ahead and in the week", async () => {
    const { api } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);

    expect(data.currentGachas).toEqual([
      {
        id: 1,
        name: "Now",
        assetBundleName: "ab_1",
        gachaType: "normal",
        startAt: NOW - DAY,
        endAt: NOW + DAY
      },
      {
        id: 6,
        name: "",
        assetBundleName: null,
        gachaType: null,
        startAt: NOW - DAY,
        endAt: NOW + DAY
      }
    ]);
    expect(data.upcomingGachas.map((gacha) => gacha.id)).toEqual([2]);
    expect(data.windowGachas.map((gacha) => gacha.id)).toEqual([1, 2, 6]);
  });

  it("finds the next show of each live in the week and the soonest one overall", async () => {
    const { api, calls } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);

    expect(data.lives.map((live) => [live.id, live.showAt])).toEqual([
      [20, NOW + DAY],
      [21, null],
      [22, NOW - 2 * DAY]
    ]);
    expect(data.lives[0]).toEqual({
      id: 20,
      name: "Live A",
      assetBundleName: "vl_a",
      startAt: NOW - 5 * DAY,
      endAt: NOW + 30 * DAY,
      showAt: NOW + DAY
    });
    expect(data.lives[2]?.name).toBe("");
    expect(data.nextLive?.id).toBe(20);
    expect(callTo(calls, "virtualLives/jp/23/schedules")).toBeUndefined();
  });

  it("has no next live when every show is over", async () => {
    const { api } = fakeApi({
      ...full,
      "virtualLives/jp/20/schedules": { items: [{ startAt: NOW - DAY }] }
    });
    const data = await loadNow(api, "jp", NOW);
    expect(data.lives[0]?.showAt).toBe(NOW - DAY);
    expect(data.nextLive).toBeNull();
  });

  it("looks at four lives at most", async () => {
    const items = Array.from({ length: 6 }, (_, index) => ({
      id: 40 + index,
      startAt: NOW,
      endAt: NOW + DAY
    }));
    const { api, calls } = fakeApi({ ...full, "virtualLives/jp/list": { items } });
    const data = await loadNow(api, "jp", NOW);

    expect(data.lives.map((live) => live.id)).toEqual([40, 41, 42, 43]);
    expect(calls.filter((call) => call.path.endsWith("/schedules"))).toHaveLength(4);
  });

  it("separates the newest song out from the ones announced ahead", async () => {
    const { api } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);

    expect(data.newestSong).toEqual({
      id: 1,
      title: "Out",
      assetBundleName: "jk_1",
      assetServer: "jp",
      publishedAt: NOW - DAY
    });
    expect(data.upcomingSongs.map((song) => song.id)).toEqual([2]);
  });

  it("lists the cards that are not out yet", async () => {
    const { api } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);
    expect(data.upcomingCards.map((card) => card.id)).toEqual([300]);
  });

  it("orders birthdays by days left, at midnight of the region's time zone", async () => {
    const { api } = fakeApi(full);
    const data = await loadNow(api, "jp", NOW);

    expect(data.birthdays.map((birthday) => [birthday.characterId, birthday.daysLeft])).toEqual([
      [2, 6],
      [3, 44],
      [1, 53]
    ]);
    // 25 December, 00:00 in Tokyo (UTC+9)
    expect(data.birthdays[0]).toEqual({
      characterId: 2,
      month: 12,
      day: 25,
      at: Date.UTC(2026, 11, 25) - 9 * HOUR,
      daysLeft: 6
    });
    expect(data.upcomingBirthdays.map((birthday) => birthday.characterId)).toEqual([2, 3]);
  });

  it("works out the birthday midnight in a western time zone", async () => {
    const answers = Object.fromEntries(
      Object.entries(full).map(([path, body]) => [path.replace("jp", "en"), body])
    );
    answers["characterProfiles/en/list"] = {
      items: [{ characterId: 7, birthday: "December 19" }]
    };
    const { api } = fakeApi(answers);
    const data = await loadNow(api, "en", NOW);

    // 04:00 on 19 December in Los Angeles (UTC-8): the birthday is today, at 00:00 local
    expect(data.birthdays).toEqual([
      { characterId: 7, month: 12, day: 19, at: Date.UTC(2026, 11, 19) + 8 * HOUR, daysLeft: 0 }
    ]);
  });

  it("uses the current time by default", async () => {
    const { api } = fakeApi(full);
    const before = Date.now();
    const data = await loadNow(api, "jp");
    expect(data.now).toBeGreaterThanOrEqual(before);
    expect(data.now).toBeLessThanOrEqual(Date.now());
  });

  it("returns empty sections when every request fails", async () => {
    const { api } = fakeApi({});
    const data = await loadNow(api, "jp", NOW);

    expect(data).toMatchObject({
      current: null,
      latest: null,
      next: null,
      upcomingEvents: [],
      timelineEvents: [],
      currentGachas: [],
      upcomingGachas: [],
      windowGachas: [],
      lives: [],
      nextLive: null,
      newestSong: null,
      upcomingSongs: [],
      upcomingCards: [],
      birthdays: [],
      upcomingBirthdays: [],
      bonus: { characters: [], attr: null, deck: [], rarity: [] }
    });
  });

  it("lets an error that is not an API error through", async () => {
    const api: MasterApi = { get: () => Promise.reject(new TypeError("broken")) };
    await expect(loadNow(api, "jp", NOW)).rejects.toThrow("broken");
  });
});
