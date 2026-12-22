import type { Json, MasterApi, Region } from "@platform/sekai-domain";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  private: { PAGE_CACHE: "", SEKAI_REMOTE_ASSET_BASE_URL: "" },
  public: { PUBLIC_REMOTE_ASSET_BASE_URL: "" }
}));
vi.mock("$app/env/private", () => env.private);
vi.mock("$app/env/public", () => env.public);

type Loader = typeof import("./event-pick.js");

/** A fresh copy of the module: its metas and songs caches are module state. */
const load = async (): Promise<Loader> => {
  vi.resetModules();
  return import("./event-pick.js");
};

const NOW = Date.parse("2026-12-19T00:00:00.000Z");

const meta = (musicId: number, difficulty: string, extra: Json = {}): Json => ({
  music_id: musicId,
  difficulty,
  music_time: 100 + musicId,
  event_rate: 100,
  base_score: 1,
  base_score_auto: 1,
  skill_score_solo: [0, 0, 0, 0, 0, 0],
  skill_score_auto: [0, 0, 0, 0, 0, 0],
  ...extra
});

const song = (id: number, extra: Json = {}): Json => ({
  id,
  title: `Song ${id}`,
  assetbundleName: `jacket_${id}`,
  tags: [],
  publishedAt: NOW - 1_000,
  difficulties: [{ musicDifficulty: "master", playLevel: 30 + id }],
  ...extra
});

const request = {
  mode: "solo",
  difficulty: "master",
  power: 10_000,
  bonus: 0,
  boost: 5,
  skills: [0, 0, 0, 0, 0, 0]
} as const;

const fakeFetch = (payload: unknown, ok = true) => {
  const fetch = vi.fn(() =>
    Promise.resolve({ ok, status: ok ? 200 : 503, json: () => Promise.resolve(payload) })
  );
  return fetch as unknown as typeof globalThis.fetch & typeof fetch;
};

/** A music list of `total` songs served in pages of 100 from `songs`. */
const musicApi = (songs: Json[], total = songs.length) => {
  const calls: { path: string; params: Json | undefined }[] = [];
  const api: MasterApi = {
    get: (path, params) => {
      calls.push({ path, params: params as Json | undefined });
      const page = Number((params as Json | undefined)?.page ?? 1);
      return Promise.resolve({
        items: page === 1 ? songs : [],
        pagination: { total }
      });
    }
  };
  return { api, calls };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  env.private.SEKAI_REMOTE_ASSET_BASE_URL = "https://internal-assets.test";
  env.public.PUBLIC_REMOTE_ASSET_BASE_URL = "https://assets.test";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("loadPickRows", () => {
  it("is unavailable for regions without JP song data and asks for nothing", async () => {
    const { loadPickRows, pickRegions } = await load();
    const { api, calls } = musicApi([]);
    const fetch = fakeFetch([]);

    expect(pickRegions).toEqual(["jp", "tw", "en", "kr"]);
    expect(await loadPickRows(api, fetch, "cn", request)).toEqual({
      status: "unavailable",
      reason: "region"
    });
    expect(calls).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("yields score and event points per released song with records at the difficulty", async () => {
    const { loadPickRows } = await load();
    const { api, calls } = musicApi([
      song(1, {
        tags: ["vocaloid"],
        difficulties: [{ musicDifficulty: "master", playLevel: 31, isPlus: true }]
      }),
      song(2, { publishedAt: NOW + 1_000 }),
      song(3),
      song(4, { publishedAt: null, difficulties: [{ musicDifficulty: "expert", playLevel: 25 }] }),
      { id: 5 }
    ]);
    const fetch = fakeFetch([
      meta(1, "master"),
      meta(1, "expert"),
      meta(2, "master"),
      meta(4, "MASTER", { event_rate: 120 }),
      { music_id: 9 }
    ]);

    const result = await loadPickRows(api, fetch, "jp", request);

    expect(calls).toEqual([{ path: "musics/jp/list", params: { page: 1, page_size: 100 } }]);
    expect(fetch).toHaveBeenCalledWith(
      "https://internal-assets.test/sekai-best-assets/music_metas.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    // score = floor(1 * 10000 * 4) = 40000; points = floor((100 + 2) * rate / 100) * 5
    expect(result).toEqual({
      status: "available",
      rows: [
        {
          musicId: 1,
          title: "Song 1",
          assetBundleName: "jacket_1",
          unit: "piapro",
          level: 31,
          plus: true,
          musicTime: 101,
          score: 40_000,
          points: 510
        },
        {
          musicId: 4,
          title: "Song 4",
          assetBundleName: "jacket_4",
          unit: null,
          level: null,
          plus: false,
          musicTime: 104,
          score: 40_000,
          points: 610
        }
      ]
    });
  });

  it.each([
    ["the private base first", "https://internal-assets.test/", "https://internal-assets.test"],
    ["the public base without a private one", "", "https://assets.test"]
  ])("reads the song records from %s", async (_, internal, expected) => {
    env.private.SEKAI_REMOTE_ASSET_BASE_URL = internal;
    const { loadPickRows } = await load();
    const fetch = fakeFetch([meta(1, "master")]);

    await loadPickRows(musicApi([song(1)]).api, fetch, "jp", request);

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${expected}/sekai-best-assets/music_metas.json`,
      expect.anything()
    );
  });

  it("reads the song records from the storage host when the only base is a path", async () => {
    env.private.SEKAI_REMOTE_ASSET_BASE_URL = "";
    env.public.PUBLIC_REMOTE_ASSET_BASE_URL = "/storage";
    const { loadPickRows } = await load();
    const fetch = fakeFetch([meta(1, "master")]);

    await loadPickRows(musicApi([song(1)]).api, fetch, "jp", request);

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "https://storage.sekai.best/sekai-best-assets/music_metas.json",
      expect.anything()
    );
  });

  it("applies the mode, bonus and skills of the request", async () => {
    const { loadPickRows } = await load();
    const { api } = musicApi([song(1)]);
    const fetch = fakeFetch([
      meta(1, "master", { base_score_auto: 0.5, skill_score_auto: [0.1, 0, 0, 0, 0, 0] })
    ]);

    const result = await loadPickRows(api, fetch, "jp", {
      mode: "auto",
      difficulty: "master",
      power: 10_000,
      bonus: 100,
      boost: 1,
      skills: [100, 0, 0, 0, 0, 0]
    });

    // score = floor((0.5 + 0.1) * 10000 * 4) = 24000; points = floor(101 * 1 * 2) = 202
    expect(result).toMatchObject({ rows: [{ score: 24_000, points: 202 }] });
  });

  it("reads the remaining song pages side by side, at most 20 pages", async () => {
    const { loadPickRows } = await load();
    const { api, calls } = musicApi([song(1)], 250);
    await loadPickRows(api, fakeFetch([meta(1, "master")]), "tw", request);
    expect(calls.map((call) => call.params?.page)).toEqual([1, 2, 3]);

    const capped = musicApi([song(1)], 5_000);
    await loadPickRows(capped.api, fakeFetch([meta(1, "master")]), "en", request);
    expect(capped.calls).toHaveLength(20);
  });

  it("reads a list without pagination as one page", async () => {
    const { loadPickRows } = await load();
    const calls: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        calls.push(path);
        return Promise.resolve({ items: [song(1)] });
      }
    };
    const result = await loadPickRows(api, fakeFetch([meta(1, "master")]), "kr", request);
    expect(calls).toEqual(["musics/kr/list"]);
    expect(result).toMatchObject({ status: "available", rows: [{ musicId: 1 }] });
  });

  it("caches the song records and each region's songs for a while", async () => {
    const { loadPickRows } = await load();
    const { api, calls } = musicApi([song(1)]);
    const fetch = fakeFetch([meta(1, "master")]);

    await loadPickRows(api, fetch, "jp", request);
    await loadPickRows(api, fetch, "jp", { ...request, power: 20_000 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);

    // another region has its own songs but shares the records
    await loadPickRows(api, fetch, "en", request);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.path)).toEqual(["musics/jp/list", "musics/en/list"]);

    // songs expire after ten minutes, the records after six hours
    vi.setSystemTime(NOW + 11 * 60_000);
    await loadPickRows(api, fetch, "jp", request);
    expect(calls).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(NOW + 7 * 3_600_000);
    await loadPickRows(api, fetch, "jp", request);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is unavailable when the records cannot be read, and tries again next time", async () => {
    const { loadPickRows } = await load();
    const { api } = musicApi([song(1)]);

    const failing = fakeFetch([], false);
    expect(await loadPickRows(api, failing, "jp", request)).toEqual({
      status: "unavailable",
      reason: "data"
    });

    const empty = fakeFetch([{ music_id: 1 }]);
    expect(await loadPickRows(api, empty, "jp", request)).toEqual({
      status: "unavailable",
      reason: "data"
    });
    expect(empty).toHaveBeenCalledTimes(1);

    const good = fakeFetch([meta(1, "master")]);
    expect(await loadPickRows(api, good, "jp", request)).toMatchObject({ status: "available" });
    expect(good).toHaveBeenCalledTimes(1);
  });

  it("is unavailable when the songs cannot be read, and tries again next time", async () => {
    const { loadPickRows } = await load();
    const fetch = fakeFetch([meta(1, "master")]);
    const broken: MasterApi = { get: () => Promise.reject(new Error("down")) };
    expect(await loadPickRows(broken, fetch, "jp", request)).toEqual({
      status: "unavailable",
      reason: "data"
    });

    const { api } = musicApi([song(1)]);
    expect(await loadPickRows(api, fetch, "jp", request)).toMatchObject({ status: "available" });
  });
});

describe("loadBoosts", () => {
  it("reads the live bonus table sorted by cost", async () => {
    const { loadBoosts } = await load();
    const paths: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        paths.push(path);
        return Promise.resolve({
          items: [
            { costBoost: 3, eventPointRate: 15 },
            { costBoost: 0, eventPointRate: 1 },
            { costBoost: 1 }
          ]
        });
      }
    };
    expect(await loadBoosts(api, "jp" as Region)).toEqual([
      { cost: 0, rate: 1 },
      { cost: 3, rate: 15 }
    ]);
    expect(paths).toEqual(["boosts/jp/list"]);
  });
});

describe("loadTeamMembers", () => {
  const cardDetail = (id: number, rarity: string, skillValue: number): Json => ({
    card: {
      id,
      cardRarity: { cardRarityType: rarity, maxSkillLevel: 4 },
      skill: {
        skillEffects: [
          {
            skillEffectType: "score_up",
            skillEffectDetails: [
              { level: 1, activateEffectValue: 10 },
              { level: 4, activateEffectValue: skillValue }
            ]
          },
          { skillEffectType: "heal", skillEffectDetails: [{ level: 4, activateEffectValue: 99 }] }
        ]
      }
    },
    params: {
      cardParameters: { param1: [1, 100], param2: [2, 200], param3: [3, 300] },
      specialTrainingPower1BonusFixed: 10,
      specialTrainingPower2BonusFixed: 20,
      specialTrainingPower3BonusFixed: 30
    },
    episodes: [
      { id: 1, title: "a", cardEpisodeBonus: 0 },
      { id: 2, title: "b" }
    ]
  });

  it("reads the power and skill of each card, leaving out one that cannot be read", async () => {
    const { loadTeamMembers } = await load();
    const paths: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        paths.push(path);
        if (path === "cards/jp/1/detail") return Promise.resolve(cardDetail(1, "rarity_4", 80));
        if (path === "cards/jp/2/detail") return Promise.resolve(cardDetail(2, "rarity_2", 30));
        if (path === "cards/jp/3/detail") return Promise.resolve({ card: {} });
        return Promise.reject(new Error("down"));
      }
    };

    const members = await loadTeamMembers(api, "jp", [1, 2, 3, 4]);

    expect(paths).toEqual([
      "cards/jp/1/detail",
      "cards/jp/2/detail",
      "cards/jp/3/detail",
      "cards/jp/4/detail"
    ]);
    // 4★ cards add the training bonus (10 + 20 + 30) to the top level's 100 + 200 + 300
    expect(members).toEqual([
      { id: 1, power: 660, skill: 80 },
      { id: 2, power: 600, skill: 30 }
    ]);
  });

  it("looks at the first five cards only", async () => {
    const { loadTeamMembers } = await load();
    const get = vi.fn(() => Promise.reject(new Error("down")));
    expect(
      await loadTeamMembers({ get } as unknown as MasterApi, "jp", [1, 2, 3, 4, 5, 6])
    ).toEqual([]);
    expect(get).toHaveBeenCalledTimes(5);
  });

  it("has no power for a card without parameters", async () => {
    const { loadTeamMembers } = await load();
    const api: MasterApi = {
      get: () => Promise.resolve({ card: { id: 8 }, params: {}, episodes: [] })
    };
    expect(await loadTeamMembers(api, "jp", [8])).toEqual([{ id: 8, power: null, skill: 0 }]);
  });
});
