import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRawMasterTable: vi.fn(),
  fetchStoryCollection: vi.fn(),
  getStoryFetchBase: vi.fn()
}));

vi.mock("#classic/server/master-db-raw.js", () => ({
  fetchRawMasterTable: mocks.fetchRawMasterTable
}));
vi.mock("#media-lab/lib/story/master-data-client.server.js", () => ({
  fetchStoryCollection: mocks.fetchStoryCollection
}));
vi.mock("#media-lab/lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => "/storage",
  getStoryFetchBase: mocks.getStoryFetchBase
}));

import {
  clearMysekaiTalkCaches,
  loadMysekaiScript,
  loadMysekaiTalkIndex,
  loadMysekaiTalkReader,
  loadMysekaiTalkSelector,
  readMysekaiTalkQuery
} from "#classic/server/story/mysekai-talk.server.js";

const tables: Record<string, unknown[]> = {
  mysekaiCharacterTalks: [
    {
      id: 3,
      mysekaiGameCharacterUnitGroupId: 1,
      mysekaiCharacterTalkConditionGroupId: 9,
      assetbundleName: "mysekai/talk/scenario/talk",
      lua: "talk_3"
    }
  ],
  mysekaiGameCharacterUnitGroups: [{ id: 1, gameCharacterUnitId1: 1 }],
  mysekaiCharacterTalkConditions: [
    {
      id: 4,
      mysekaiCharacterTalkConditionType: "mysekai_fixture_id",
      mysekaiCharacterTalkConditionTypeValue: 272
    }
  ],
  mysekaiCharacterTalkConditionGroups: [{ id: 1, groupId: 9, mysekaiCharacterTalkConditionId: 4 }],
  mysekaiFixtures: [{ id: 272, name: "Table", assetbundleName: "mdl_table" }],
  gameCharacterUnits: [{ id: 1, gameCharacterId: 1, unit: "light_sound" }]
};

const script = [
  "-- シナリオID : scenario_3",
  'label("一歌")',
  'voice("talk", "voice_3_01", Characters.Ichika)',
  'text("Hello")',
  "wait_click()"
].join("\n");

const scriptFetch = (ok = true) =>
  vi.fn(async () => new Response(ok ? script : "missing", { status: ok ? 200 : 404 }));

describe("MySekai talk loaders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMysekaiTalkCaches();
    mocks.getStoryFetchBase.mockReturnValue("https://assets.test");
    mocks.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
      structuredClone(tables[table] ?? null)
    );
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) =>
      name === "gameCharacters" ? [{ id: 1, firstName: "星乃", givenName: "一歌" }] : []
    );
  });

  it("reads one talk with its fixture, chibi icon and voice", async () => {
    const fetchFn = scriptFetch();
    const result = await loadMysekaiTalkReader({ region: "jp", talkId: 3, fetch: fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://assets.test/sekai-jp-assets/mysekai/talk/scenario/talk/talk_3.lua.txt"
    );
    expect(result).toEqual({
      status: "ok",
      talk: {
        id: 3,
        fixture: {
          id: 272,
          name: "Table",
          thumbnailUrl: "/storage/sekai-jp-assets/mysekai/thumbnail/fixture/mdl_table_1.webp",
          href: "/classic/mysekai/fixture/jp/272"
        },
        lines: [
          {
            unitId: 1,
            chibiUrl: "/classic/chibi/1.webp",
            name: "一歌",
            text: "Hello",
            voiceUrls: ["/storage/sekai-jp-assets/mysekai/talk/voice/scenario_3/voice_3_01.mp3"]
          }
        ]
      }
    });
  });

  it("degrades when the region has no talk table, the talk is unknown or the script is missing", async () => {
    expect(await loadMysekaiTalkReader({ region: "jp", talkId: 99, fetch: scriptFetch() })).toEqual(
      { status: "not-found" }
    );
    expect(
      await loadMysekaiTalkReader({ region: "jp", talkId: 3, fetch: scriptFetch(false) })
    ).toEqual({ status: "load-error" });

    clearMysekaiTalkCaches();
    mocks.fetchRawMasterTable.mockResolvedValue(null);
    expect(await loadMysekaiTalkReader({ region: "kr", talkId: 3, fetch: scriptFetch() })).toEqual({
      status: "unavailable"
    });
  });

  it("lists no talks until a character is picked, then the page with first lines", async () => {
    const empty = await loadMysekaiTalkSelector({
      region: "jp",
      url: new URL("http://localhost/storyreader/mysekaiTalk"),
      fetch: scriptFetch()
    });
    expect(empty.available).toBe(true);
    expect(empty.talks).toEqual([]);
    expect(empty.characters[0]).toMatchObject({
      id: 1,
      selected: false,
      href: "/classic/storyreader/mysekaiTalk?chara=1"
    });

    const picked = await loadMysekaiTalkSelector({
      region: "jp",
      url: new URL("http://localhost/storyreader/mysekaiTalk?chara=1&region=jp"),
      fetch: scriptFetch()
    });
    expect(picked.talks).toEqual([
      expect.objectContaining({
        id: 3,
        href: "/classic/story-reader/jp/mysekai-talk/3",
        firstText: "Hello",
        chibis: [{ unitId: 1, name: "星乃 一歌", url: "/classic/chibi/1.webp" }]
      })
    ]);
    expect(picked.characters[0]?.href).toBe("/classic/storyreader/mysekaiTalk?region=jp");
    expect(picked.fixtureFilters.map((filter) => filter.href)).toEqual([
      "/classic/storyreader/mysekaiTalk?region=jp&chara=1",
      "/classic/storyreader/mysekaiTalk?region=jp&chara=1&fixture=fixture",
      "/classic/storyreader/mysekaiTalk?region=jp&chara=1&fixture=non-fixture"
    ]);
  });

  it("marks the list unavailable when the tables are missing", async () => {
    mocks.fetchRawMasterTable.mockResolvedValue(null);
    const view = await loadMysekaiTalkSelector({
      region: "cn",
      url: new URL("http://localhost/storyreader/mysekaiTalk?chara=1"),
      fetch: scriptFetch()
    });
    expect(view.available).toBe(false);
    expect(view.talks).toEqual([]);
  });

  it("shares scripts across requests only when the asset base does not depend on the origin", async () => {
    const talk = { assetbundleName: "talk", lua: "a" };
    const originFetch = vi.fn(async (url: string) => new Response(`text("${url}")`));
    const firstLine = async (origin: string) =>
      (await loadMysekaiScript(talk, { fetch: originFetch as typeof fetch, origin }))?.lines[0]
        ?.text;

    const shared = await firstLine("https://a.test");
    expect(await firstLine("https://b.test")).toEqual(shared);
    expect(originFetch).toHaveBeenCalledTimes(1);

    clearMysekaiTalkCaches();
    originFetch.mockClear();
    mocks.getStoryFetchBase.mockImplementation((origin?: string) =>
      origin ? `${origin}/storage` : "/storage"
    );
    const fromA = await firstLine("https://a.test");
    const fromB = await firstLine("https://b.test");
    expect(originFetch).toHaveBeenCalledTimes(2);
    expect(fromA).toContain("https://a.test/storage/");
    expect(fromB).toContain("https://b.test/storage/");
  });
});

describe("readMysekaiTalkQuery", () => {
  const read = (query: string) =>
    readMysekaiTalkQuery(new URL(`http://localhost/storyreader/mysekaiTalk${query}`));

  it("defaults to no filter on the first page", () => {
    expect(read("")).toEqual({ characters: [], units: [], fixture: "all", page: 1 });
  });

  it("keeps distinct positive character ids up to 26 from every chara parameter", () => {
    expect(read("?chara=3,1,3&chara=abc,-2,0,27,1.5&chara=21").characters).toEqual([3, 1, 21]);
  });

  it("keeps non-empty unit codes of at most 32 characters", () => {
    expect(read(`?unit=idol,,street&unit=${"x".repeat(33)}`).units).toEqual(["idol", "street"]);
  });

  it("reads a known fixture filter and ignores an unknown one", () => {
    expect(read("?fixture=non-fixture").fixture).toBe("non-fixture");
    expect(read("?fixture=chairs").fixture).toBe("all");
  });

  it("reads a positive whole page number and falls back to the first page", () => {
    expect(read("?page=4").page).toBe(4);
    expect(read("?page=0").page).toBe(1);
    expect(read("?page=2.5").page).toBe(1);
    expect(read("?page=x").page).toBe(1);
  });
});

describe("MySekai talk index and scripts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMysekaiTalkCaches();
    mocks.getStoryFetchBase.mockReturnValue("https://assets.test");
  });

  it("reuses the joined index while the raw tables are unchanged", async () => {
    const shared = Object.fromEntries(
      Object.entries(tables).map(([name, rows]) => [name, structuredClone(rows)])
    );
    mocks.fetchRawMasterTable.mockImplementation(
      async (_region: string, table: string) => shared[table] ?? null
    );
    const first = await loadMysekaiTalkIndex("jp");
    expect(await loadMysekaiTalkIndex("jp")).toBe(first);
    expect(mocks.fetchRawMasterTable).toHaveBeenCalledWith("jp", "mysekaiCharacterTalks", {});

    shared.mysekaiCharacterTalks = structuredClone(tables.mysekaiCharacterTalks);
    const rebuilt = await loadMysekaiTalkIndex("jp");
    expect(rebuilt).not.toBe(first);
    expect(rebuilt?.byId.has(3)).toBe(true);
  });

  it("returns null when a script cannot be fetched", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    });
    await expect(
      loadMysekaiScript({ assetbundleName: "talk", lua: "a" }, { fetch: failing })
    ).resolves.toBeNull();
  });

  it("drops the oldest cached script once the cache is full", async () => {
    const fetchFn = vi.fn(async (url: string) => new Response(`text("${url}")`));
    const load = (lua: string) =>
      loadMysekaiScript({ assetbundleName: "talk", lua }, { fetch: fetchFn as typeof fetch });
    for (let i = 0; i <= 400; i += 1) await load(`s${i}`);
    expect(fetchFn).toHaveBeenCalledTimes(401);
    await load("s400");
    expect(fetchFn).toHaveBeenCalledTimes(401);
    await load("s0");
    expect(fetchFn).toHaveBeenCalledTimes(402);
  });
});

describe("MySekai talk selector view", () => {
  const manyTalks = (count: number) => ({
    ...tables,
    mysekaiCharacterTalks: Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      mysekaiGameCharacterUnitGroupId: 1,
      mysekaiCharacterTalkConditionGroupId: 0,
      assetbundleName: "talk",
      lua: `t${i + 1}`
    }))
  });

  const serveTables = (source: Record<string, unknown[]>) => {
    mocks.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
      structuredClone(source[table] ?? null)
    );
  };

  const view = (query: string, fetchFn = scriptFetch()) =>
    loadMysekaiTalkSelector({
      region: "jp",
      url: new URL(`http://localhost/storyreader/mysekaiTalk${query}`),
      fetch: fetchFn
    });

  beforeEach(() => {
    vi.clearAllMocks();
    clearMysekaiTalkCaches();
    mocks.getStoryFetchBase.mockReturnValue("https://assets.test");
    serveTables(tables);
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) => {
      if (name === "gameCharacters")
        return [
          { id: 1, firstName: "星乃", givenName: "一歌" },
          { id: 21, givenName: "ミク" },
          { id: 99, givenName: "Guest" }
        ];
      return [
        { unit: "idol", unitName: "MORE MORE JUMP!", seq: 2 },
        { unit: "light_sound", unitName: "Leo/need", seq: 1 },
        { unit: "guest" }
      ];
    });
  });

  it("lists the region's characters and its units in table order", async () => {
    const result = await view("");
    expect(result.characters.map((character) => character.id)).toEqual([1, 21]);
    expect(result.characters[1]).toMatchObject({ name: "ミク", avatarUrl: expect.any(String) });
    expect(result.units.map((unit) => unit.unit)).toEqual(["guest", "light_sound", "idol"]);
    expect(result.units[0]).toMatchObject({ name: undefined, logoUrl: null });
    expect(result.units[1]?.logoUrl).toBe("/classic/logos/logo_light_sound.png");
    expect(result.showUnitFilter).toBe(false);
    expect(result.pages).toEqual([]);
  });

  it("falls back to all 26 characters and the six units when the collections fail", async () => {
    mocks.fetchStoryCollection.mockRejectedValue(new Error("down"));
    const result = await view("");
    expect(result.characters).toHaveLength(26);
    expect(result.characters[4]).toMatchObject({ id: 5, name: "#5" });
    expect(result.units.map((unit) => [unit.unit, unit.name])).toEqual([
      ["light_sound", "light_sound"],
      ["idol", "idol"],
      ["street", "street"],
      ["theme_park", "theme_park"],
      ["school_refusal", "school_refusal"],
      ["piapro", "piapro"]
    ]);
  });

  it("keeps the unit filter in links only while a Virtual Singer is picked", async () => {
    const singer = await view("?chara=21&unit=idol");
    expect(singer.showUnitFilter).toBe(true);
    expect(singer.units.find((unit) => unit.unit === "idol")).toMatchObject({
      selected: true,
      href: "/classic/storyreader/mysekaiTalk?chara=21"
    });
    expect(singer.units.find((unit) => unit.unit === "light_sound")?.href).toBe(
      "/classic/storyreader/mysekaiTalk?chara=21&unit=idol%2Clight_sound"
    );
    expect(singer.unitSelectAllHref).toBe(
      "/classic/storyreader/mysekaiTalk?chara=21&unit=guest%2Clight_sound%2Cidol"
    );
    expect(singer.unitClearHref).toBe("/classic/storyreader/mysekaiTalk?chara=21");
    expect(singer.clearHref).toBe("/classic/storyreader/mysekaiTalk");

    const member = await view("?chara=1&unit=idol");
    expect(member.showUnitFilter).toBe(false);
    expect(member.units.find((unit) => unit.unit === "light_sound")?.href).toBe(
      "/classic/storyreader/mysekaiTalk?chara=1"
    );
  });

  it("pages the talks and links each shown page number", async () => {
    serveTables(manyTalks(60));
    const result = await view("?chara=1&fixture=non-fixture&page=5");
    expect(result.page).toBe(5);
    expect(result.talks.map((talk) => talk.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => 49 + i)
    );
    expect(result.pages).toEqual([
      {
        page: 1,
        href: "/classic/storyreader/mysekaiTalk?chara=1&fixture=non-fixture"
      },
      { page: null, href: null },
      {
        page: 4,
        href: "/classic/storyreader/mysekaiTalk?chara=1&fixture=non-fixture&page=4"
      },
      {
        page: 5,
        href: "/classic/storyreader/mysekaiTalk?chara=1&fixture=non-fixture&page=5"
      }
    ]);
    expect(result.talks[0]?.fixture).toBeUndefined();
  });

  it("shows the last page for a page number past the end", async () => {
    serveTables(manyTalks(13));
    const result = await view("?chara=1&page=9");
    expect(result.page).toBe(2);
    expect(result.talks.map((talk) => talk.id)).toEqual([13]);
  });

  it("names a talk member without a known character by its unit id and has no chibi for it", async () => {
    serveTables({
      ...tables,
      mysekaiGameCharacterUnitGroups: [{ id: 1, gameCharacterUnitId1: 1, gameCharacterUnitId2: 99 }]
    });
    const result = await view("?chara=1", scriptFetch(false));
    expect(result.talks[0]?.chibis).toEqual([
      { unitId: 1, name: "星乃 一歌", url: "/classic/chibi/1.webp" },
      { unitId: 99, name: "Guest", url: null }
    ]);
    expect(result.talks[0]?.firstText).toBeUndefined();
  });
});

describe("MySekai talk reader lines", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMysekaiTalkCaches();
    mocks.getStoryFetchBase.mockReturnValue("https://assets.test");
    mocks.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
      structuredClone(
        table === "mysekaiCharacterTalkConditionGroups" ? [] : (tables[table] ?? null)
      )
    );
    mocks.fetchStoryCollection.mockResolvedValue([
      { id: 1, givenName: "一歌" },
      { id: 2, givenName: "咲希" }
    ]);
  });

  it("speaks a line without a label by its voice character and one outside the talk without a chibi", async () => {
    const source = [
      "-- シナリオID : scenario_3",
      'voice("talk", "voice_3_01", Characters.Miku)',
      'text("No label")',
      "wait_click()",
      'label("咲希")',
      'text("Not in the talk")',
      "wait_click()",
      'label("Stranger")',
      'text("Unknown")',
      "wait_click()"
    ].join("\n");
    const result = await loadMysekaiTalkReader({
      region: "jp",
      talkId: 3,
      fetch: vi.fn(async () => new Response(source))
    });
    if (result.status !== "ok") throw new Error(`expected a talk, got ${result.status}`);
    expect(result.talk.fixture).toBeUndefined();
    expect(result.talk.lines).toEqual([
      {
        unitId: 0,
        chibiUrl: null,
        name: "Miku",
        text: "No label",
        voiceUrls: ["/storage/sekai-jp-assets/mysekai/talk/voice/scenario_3/voice_3_01.mp3"]
      },
      { unitId: 0, chibiUrl: null, name: "咲希", text: "Not in the talk", voiceUrls: [] },
      { unitId: 0, chibiUrl: null, name: "Stranger", text: "Unknown", voiceUrls: [] }
    ]);
  });
});
