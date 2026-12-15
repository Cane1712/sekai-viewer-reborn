import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRawMasterTable: vi.fn(),
  fetchStoryCollection: vi.fn(),
  getStoryFetchBase: vi.fn()
}));

vi.mock("#classic/server/master-db-raw.js", () => ({
  fetchRawMasterTable: mocks.fetchRawMasterTable
}));
vi.mock("#lib/story/master-data-client.server.js", () => ({
  fetchStoryCollection: mocks.fetchStoryCollection
}));
vi.mock("#lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => "/storage",
  getStoryFetchBase: mocks.getStoryFetchBase
}));
vi.mock("$app/env/public", () => ({ PUBLIC_CONTENT_SITE_BASE_URL: "https://content.test" }));

import {
  clearMysekaiTalkCaches,
  loadMysekaiScript,
  loadMysekaiTalkReader,
  loadMysekaiTalkSelector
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
          href: "https://content.test/mysekai/fixture/jp/272"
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
