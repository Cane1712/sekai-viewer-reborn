import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchStoryCollection: vi.fn(),
  fetchStoryCollections: vi.fn(),
  fetchEventStoriesByEvent: vi.fn(),
  fetchStoryCardSummary: vi.fn(),
  fetchStoryCardsByCharacter: vi.fn(),
  fetchCardEpisodesByCardIds: vi.fn(),
  fetchEventStoryOutline: vi.fn(async (): Promise<string | undefined> => undefined)
}));

vi.mock("#media-lab/lib/story/master-data-client.server.js", () => mocks);
vi.mock("#classic/server/story/master-data-extras.server.js", () => mocks);
vi.mock("#media-lab/lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => "/storage"
}));

import {
  buildReaderTrail,
  loadSelectorLevel,
  selectorRegion,
  SelectorNotFoundError
} from "#classic/server/story/classic-selector.server.js";

const options = { kind: "text" as const, region: "jp" as const, fetch: vi.fn(), now: 1000 };

describe("classic story selector levels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists released events newest first with their story banners", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([
      { id: 1, name: "Old", assetBundleName: "event_old", startAt: 10 },
      { id: 2, name: "New", assetBundleName: "event_new", startAt: 20 },
      { id: 3, name: "Future", assetBundleName: "event_future", startAt: 5000 }
    ]);
    const level = await loadSelectorLevel("eventStory", [], options);
    expect(level.tiles.map((tile) => tile.title)).toEqual(["New", "Old"]);
    expect(level.tiles[0]).toMatchObject({
      href: "/classic/storyreader/eventStory/2",
      imageUrl:
        "/storage/sekai-jp-assets/event_story/event_new/screen_image/banner_event_story.webp"
    });
  });

  it("passes an asked region on to the next level", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([
      { id: 2, name: "New", assetBundleName: "event_new", startAt: 20 }
    ]);
    const level = await loadSelectorLevel("eventStory", [], {
      ...options,
      region: "en",
      searchParams: new URLSearchParams("region=en&sort_by=startAt")
    });
    expect(level.tiles[0]?.href).toBe("/classic/storyreader/eventStory/2?region=en");
  });

  it("applies the event filter from the query and reports the window", async () => {
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) =>
      name === "unitProfiles"
        ? [{ unit: "idol", unitName: "MORE MORE JUMP!" }]
        : [
            { id: 1, name: "Old", eventType: "marathon", unit: "idol", startAt: 10 },
            { id: 2, name: "New", eventType: "cheerful_carnival", unit: "none", startAt: 20 },
            { id: 3, name: "Mid", eventType: "marathon", startAt: 15 }
          ]
    );
    const level = await loadSelectorLevel("eventStory", [], {
      ...options,
      searchParams: new URLSearchParams("event_type=marathon&sort_by=startAt&sort_order=asc")
    });
    expect(level.tiles.map((tile) => tile.title)).toEqual(["Old", "Mid"]);
    expect(level.tiles.map((tile) => tile.contentKey)).toEqual(["event_name:1", "event_name:3"]);
    expect(level.filter).toMatchObject({ kind: "event", total: 2, shown: 2 });
    if (level.filter?.kind !== "event") throw new Error("expected the event filter");
    expect(level.filter.value.sortBy).toBe("startAt");
    expect(level.filter.unitOptions.find((option) => option.value === "idol")).toMatchObject({
      label: "MORE MORE JUMP!",
      src: expect.stringContaining("logo_idol.png")
    });
  });

  it("filters events by unit (mixed is unit-less) and by title search", async () => {
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) =>
      name === "unitProfiles"
        ? []
        : [
            { id: 1, name: "Alpha", unit: "idol", startAt: 10 },
            { id: 2, name: "Beta", unit: "none", startAt: 20 },
            { id: 3, name: "Gamma", startAt: 30 }
          ]
    );
    const mixed = await loadSelectorLevel("eventStory", [], {
      ...options,
      searchParams: new URLSearchParams("unit=mixed")
    });
    expect(mixed.tiles.map((tile) => tile.key)).toEqual(["3", "2"]);
    const search = await loadSelectorLevel("eventStory", [], {
      ...options,
      searchParams: new URLSearchParams("q=alp")
    });
    expect(search.tiles.map((tile) => tile.key)).toEqual(["1"]);
  });

  it("renders one page of events and widens it with limit", async () => {
    const events = Array.from({ length: 60 }, (_, index) => ({
      id: index + 1,
      name: `Event ${index + 1}`,
      startAt: 1
    }));
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) =>
      name === "unitProfiles" ? [] : events
    );
    const first = await loadSelectorLevel("eventStory", [], options);
    expect(first.tiles).toHaveLength(48);
    expect(first.tiles[0]?.key).toBe("60");
    expect(first.filter).toMatchObject({ total: 60, shown: 48 });
    const more = await loadSelectorLevel("eventStory", [], {
      ...options,
      searchParams: new URLSearchParams("limit=96")
    });
    expect(more.tiles).toHaveLength(60);
    expect(more.filter).toMatchObject({ total: 60, shown: 60 });
  });

  it("passes the card filter to the API and searches titles and ids", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([{ id: 3, firstName: "A", givenName: "B" }]);
    mocks.fetchStoryCardsByCharacter.mockResolvedValue([
      { id: 10, name: "First Light" },
      { id: 11, name: "Second" }
    ]);
    const level = await loadSelectorLevel("cardStory", ["3"], {
      ...options,
      searchParams: new URLSearchParams(
        "rarity=rarity_4&attr=cool&skill=score_up&sort_by=releaseAt&sort_order=desc&q=%2311"
      )
    });
    expect(mocks.fetchStoryCardsByCharacter).toHaveBeenCalledWith("jp", 3, expect.anything(), {
      rarities: ["rarity_4"],
      attrs: ["cool"],
      skills: ["score_up"],
      sortBy: "releaseAt",
      sortOrder: "desc",
      spoiler: false
    });
    expect(level.tiles.map((tile) => tile.key)).toEqual(["11"]);
    expect(level.filter).toMatchObject({ kind: "card", total: 1, shown: 1 });
  });

  it("keeps classic's card order and windows the card level", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([{ id: 3, firstName: "A", givenName: "B" }]);
    mocks.fetchStoryCardsByCharacter.mockResolvedValue(
      Array.from({ length: 50 }, (_, index) => ({ id: index + 1, name: `Card ${index + 1}` }))
    );
    const level = await loadSelectorLevel("cardStory", ["3"], options);
    expect(mocks.fetchStoryCardsByCharacter).toHaveBeenCalledWith(
      "jp",
      3,
      expect.anything(),
      expect.objectContaining({ sortBy: "id", sortOrder: "asc", rarities: [] })
    );
    expect(level.tiles).toHaveLength(48);
    expect(level.tiles[0]?.title).toBe("Card 1");
    expect(level.filter).toMatchObject({ kind: "card", total: 50, shown: 48 });
  });

  it("links event episodes straight to the reader and names the event", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([{ id: 2, name: "New" }]);
    mocks.fetchEventStoriesByEvent.mockResolvedValue([
      {
        id: 9,
        eventId: 2,
        assetbundleName: "event_new",
        eventStoryEpisodes: [
          { id: 2, episodeNo: 2, title: "B", assetbundleName: "event_new_02" },
          { id: 1, episodeNo: 1, title: "A", assetbundleName: "event_new_01" }
        ]
      }
    ]);
    // Reborn's event story rows carry no outline; it comes from the raw table.
    mocks.fetchEventStoryOutline.mockResolvedValueOnce("Synopsis");
    const level = await loadSelectorLevel("eventStory", ["2"], options);
    expect(level.trail).toEqual(["New"]);
    expect(level.outline).toBe("Synopsis");
    expect(level.tiles.map((tile) => tile.href)).toEqual([
      "/classic/story-reader/jp/event/2-1",
      "/classic/story-reader/jp/event/2-2"
    ]);
  });

  it("throws not-found for an event without stories", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([]);
    mocks.fetchEventStoriesByEvent.mockResolvedValue([]);
    await expect(loadSelectorLevel("eventStory", ["7"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
  });

  it("maps area-talk casts to game characters for the filter", async () => {
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) => {
      if (name === "areas") return [{ id: 5, name: "Stage", areaType: "spirit_world" }];
      if (name === "actionSets")
        return [
          { id: 30, areaId: 5, scenarioId: "s30", characterIds: [101, 102] },
          { id: 31, areaId: 5 },
          { id: 32, areaId: 6, scenarioId: "s32", characterIds: [101] }
        ];
      if (name === "character2ds")
        return [
          { id: 101, characterType: "game_character", characterId: 1 },
          { id: 102, characterType: "mob", characterId: 1 }
        ];
      return [{ id: 1, firstName: "Hoshino", givenName: "Ichika" }];
    });
    const level = await loadSelectorLevel("areaTalk", ["5"], {
      ...options,
      kind: "live2d"
    });
    expect(level.layout).toBe("talk");
    expect(level.tiles).toHaveLength(1);
    expect(level.tiles[0]?.href).toBe("/classic/live2d/story-reader/jp/area-talk/30");
    expect(level.tileCharacters).toEqual({ "30": [1] });
    expect(level.characterOptions?.[0]).toMatchObject({ id: 1, name: "Hoshino Ichika" });
  });

  it("builds card story reader breadcrumbs from the episode's card, in the story's region", async () => {
    mocks.fetchStoryCardSummary.mockResolvedValue({ id: 250, name: "Prefix", characterId: 3 });
    mocks.fetchStoryCollection.mockResolvedValue([
      { id: 3, firstName: "Mochizuki", givenName: "Honami" }
    ]);
    const trail = await buildReaderTrail({
      kind: "text",
      region: "en",
      storyType: "card",
      storyId: "512",
      episodeTitle: "Side story",
      sourceId: 250,
      fetch: vi.fn()
    });
    expect(trail).toEqual([
      {
        label: "Mochizuki Honami",
        href: "/classic/storyreader/cardStory/3?region=en",
        contentKey: "character_name:3"
      },
      {
        label: "Prefix",
        href: "/classic/storyreader/cardStory/3/250?region=en",
        contentKey: "card_prefix:250"
      },
      { label: "Side story", contentKey: "card_episode_title:Side story" }
    ]);
  });

  it("keys an event reader's episode crumb by the event story, so it translates", async () => {
    const trail = await buildReaderTrail({
      kind: "text",
      region: "jp",
      storyType: "event",
      storyId: "34-1",
      chapterTitle: "Event",
      episodeTitle: "EP1",
      episodeTitleKey: "event_story_episode_title:1-1",
      fetch: vi.fn()
    });
    expect(trail).toEqual([
      {
        label: "Event",
        href: "/classic/storyreader/eventStory/34?region=jp",
        contentKey: "event_name:34"
      },
      { label: "EP1", contentKey: "event_story_episode_title:1-1" }
    ]);
  });
});

// Answers `fetchStoryCollection` / `fetchStoryCollections` from one table per collection name.
const serveCollections = (tables: Record<string, unknown[]>): void => {
  mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) => {
    if (!(name in tables)) throw new Error(`unexpected collection ${name}`);
    return tables[name];
  });
  mocks.fetchStoryCollections.mockImplementation(async (_region: string, names: string[]) =>
    Object.fromEntries(names.map((name) => [name, tables[name]]))
  );
};

describe("selectorRegion", () => {
  it("reads the asked region", () => {
    expect(selectorRegion(new URL("https://x.test/storyreader?region=tw"))).toBe("tw");
  });

  it("falls back to the default region without or with an unknown one", () => {
    expect(selectorRegion(new URL("https://x.test/storyreader"))).toBe("jp");
    expect(selectorRegion(new URL("https://x.test/storyreader?region=zz"))).toBe("jp");
  });
});

describe("event selector levels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists an event without a banner and one without a start time", async () => {
    serveCollections({ events: [{ id: 4, name: "No banner" }], unitProfiles: [] });
    const level = await loadSelectorLevel("eventStory", [], options);
    expect(level.tiles).toEqual([
      expect.objectContaining({ key: "4", title: "No banner", imageUrl: null })
    ]);
  });

  it("labels the unit options with their codes when the unit profiles fail", async () => {
    mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) => {
      if (name === "unitProfiles") throw new Error("down");
      return [];
    });
    const level = await loadSelectorLevel("eventStory", [], options);
    if (level.filter?.kind !== "event") throw new Error("expected the event filter");
    expect(level.filter.unitOptions.find((option) => option.value === "street")).toMatchObject({
      label: "street",
      src: "/classic/logos/logo_street.png"
    });
    expect(level.filter.unitOptions.some((option) => option.value === "mixed")).toBe(false);
  });

  it("names an event missing from the list by its id and keeps going without an outline", async () => {
    serveCollections({ events: [] });
    mocks.fetchEventStoriesByEvent.mockResolvedValue([
      { id: 3, eventId: 7, assetbundleName: "ev", eventStoryEpisodes: [] }
    ]);
    mocks.fetchEventStoryOutline.mockRejectedValueOnce(new Error("raw table down"));
    const level = await loadSelectorLevel("eventStory", ["7"], options);
    expect(level.trail).toEqual(["#7"]);
    expect(level.trailKeys).toEqual([undefined]);
    expect(level.outline).toBeUndefined();
    expect(level.tiles).toEqual([]);
  });

  it("builds episode images and title keys from the event story", async () => {
    serveCollections({ events: [{ id: 2, name: "New" }] });
    mocks.fetchEventStoriesByEvent.mockResolvedValue([
      {
        id: 9,
        eventId: 2,
        assetbundleName: "event_new",
        eventStoryEpisodes: [{ id: 1, episodeNo: 1, title: "A", assetbundleName: "event_new_01" }]
      }
    ]);
    const level = await loadSelectorLevel("eventStory", ["2"], { ...options, kind: "live2d" });
    expect(level.tiles[0]).toEqual({
      key: "1",
      href: "/classic/live2d/story-reader/jp/event/2-1",
      title: "A",
      contentKey: "event_story_episode_title:9-1",
      imageUrl: "/storage/sekai-jp-assets/event_story/event_new/episode_image/event_new_01.webp"
    });
  });
});

describe("unit selector levels", () => {
  const unitTables = {
    unitProfiles: [
      { unit: "piapro", unitName: "VIRTUAL SINGER", seq: 1 },
      { unit: "idol", unitName: "MORE MORE JUMP!", seq: 3 },
      { unit: "light_sound", unitName: "Leo/need", seq: 2 },
      { unit: "other", unitName: "Others", seq: 9 },
      { unit: "street", unitName: "Vivid BAD SQUAD", seq: 4 }
    ],
    unitStories: [
      { unit: "idol", chapters: [] },
      { unit: "piapro", chapters: [] },
      { unit: "light_sound", chapters: [] },
      { unit: "other", chapters: [] },
      {
        unit: "street",
        chapters: [
          {
            id: 22,
            chapterNo: 2,
            title: "Second",
            assetbundleName: "street_02",
            episodes: [
              { id: 202, episodeNo: 2, title: "Ep 2", assetbundleName: "street_02_02" },
              { id: 201, episodeNo: 1, title: "Ep 1", assetbundleName: "street_02_01" }
            ]
          },
          { id: 21, chapterNo: 1, title: "First", assetbundleName: "street_01", episodes: [] }
        ]
      },
      { unit: "nameless", chapters: [] }
    ]
  };

  beforeEach(() => {
    vi.clearAllMocks();
    serveCollections(unitTables);
  });

  it("lists units with stories in classic's order, other units last", async () => {
    const level = await loadSelectorLevel("unitStory", [], options);
    expect(level.tiles.map((tile) => tile.key)).toEqual([
      "light_sound",
      "idol",
      "street",
      "piapro",
      "other"
    ]);
    expect(level.tiles[0]).toEqual({
      key: "light_sound",
      href: "/classic/storyreader/unitStory/light_sound",
      title: "Leo/need",
      contentKey: "unit_profile:light_sound.name",
      imageUrl: "/classic/logos/logo_light_sound.png"
    });
    expect(level.tiles.at(-1)?.imageUrl).toBeNull();
  });

  it("orders units of the same rank by their seq, a missing seq first", async () => {
    serveCollections({
      unitProfiles: [
        { unit: "beta", unitName: "Beta", seq: 2 },
        { unit: "alpha", unitName: "Alpha" },
        { unit: "gamma", unitName: "Gamma", seq: 1 }
      ],
      unitStories: [
        { unit: "alpha", chapters: [] },
        { unit: "beta", chapters: [] },
        { unit: "gamma", chapters: [] }
      ]
    });
    const level = await loadSelectorLevel("unitStory", [], options);
    expect(level.tiles.map((tile) => tile.key)).toEqual(["alpha", "gamma", "beta"]);
  });

  it("lists no units when the region has no unit profiles", async () => {
    serveCollections({ unitProfiles: undefined as unknown as unknown[], unitStories: [] });
    const level = await loadSelectorLevel("unitStory", [], options);
    expect(level.tiles).toEqual([]);
  });

  it("lists a unit's chapters in order", async () => {
    const level = await loadSelectorLevel("unitStory", ["street"], options);
    expect(level.trail).toEqual(["Vivid BAD SQUAD"]);
    expect(level.trailKeys).toEqual(["unit_profile:street.name"]);
    expect(level.tiles).toEqual([
      {
        key: "21",
        href: "/classic/storyreader/unitStory/street/1",
        title: "First",
        contentKey: "unit_story_chapter_title:street-1"
      },
      {
        key: "22",
        href: "/classic/storyreader/unitStory/street/2",
        title: "Second",
        contentKey: "unit_story_chapter_title:street-2"
      }
    ]);
  });

  it("names a unit without a profile by its code", async () => {
    const level = await loadSelectorLevel("unitStory", ["nameless"], options);
    expect(level.trail).toEqual(["nameless"]);
  });

  it("links a chapter's episodes in order to the reader", async () => {
    const level = await loadSelectorLevel("unitStory", ["street", "2"], options);
    expect(level.trail).toEqual(["Vivid BAD SQUAD", "Second"]);
    expect(level.trailKeys).toEqual([
      "unit_profile:street.name",
      "unit_story_chapter_title:street-2"
    ]);
    expect(level.tiles.map((tile) => tile.href)).toEqual([
      "/classic/story-reader/jp/unit/street-2-1",
      "/classic/story-reader/jp/unit/street-2-2"
    ]);
    expect(level.tiles[0]).toMatchObject({
      contentKey: "unit_story_episode_title:street-2-1",
      imageUrl: "/storage/sekai-jp-assets/story/episode_image/street_02/street_02_01.webp"
    });
  });

  it("throws not-found for an unknown unit or chapter", async () => {
    await expect(loadSelectorLevel("unitStory", ["nope"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
    await expect(loadSelectorLevel("unitStory", ["street", "9"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
  });
});

describe("character and card selector levels", () => {
  const characterTables = {
    characterProfiles: [{ characterId: 2 }, { characterId: 1 }, { characterId: 99 }],
    gameCharacters: [
      { id: 1, firstName: "Hoshino", givenName: "Ichika" },
      { id: 2, givenName: "Saki" }
    ]
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists characters by id, linking straight to their stories", async () => {
    serveCollections(characterTables);
    const level = await loadSelectorLevel("charaStory", [], options);
    expect(level.tiles).toEqual([
      {
        key: "1",
        href: "/classic/story-reader/jp/character/1",
        title: "Hoshino Ichika",
        contentKey: "character_name:1",
        iconUrl: "/chr_ts/chr_ts_1_g1.png"
      },
      expect.objectContaining({ key: "2", title: "Saki" }),
      expect.objectContaining({ key: "99", title: "#99", iconUrl: null })
    ]);
  });

  it("names characters by id when the region has no game characters", async () => {
    serveCollections({
      characterProfiles: [{ characterId: 3 }],
      gameCharacters: undefined as unknown as unknown[]
    });
    const level = await loadSelectorLevel("charaStory", [], options);
    expect(level.tiles[0]?.title).toBe("#3");
  });

  it("lists characters at the card root, linking to their card level", async () => {
    serveCollections(characterTables);
    const level = await loadSelectorLevel("cardStory", [], options);
    expect(level.tiles.map((tile) => tile.href)).toEqual([
      "/classic/storyreader/cardStory/1",
      "/classic/storyreader/cardStory/2",
      "/classic/storyreader/cardStory/99"
    ]);
  });

  it("shows a card's thumbnail and names an unknown character by id", async () => {
    serveCollections({ gameCharacters: [] });
    mocks.fetchStoryCardsByCharacter.mockResolvedValue([
      { id: 10, name: "First Light", assetBundleName: "res001_no010" }
    ]);
    const level = await loadSelectorLevel("cardStory", ["4"], options);
    expect(level.trail).toEqual(["#4"]);
    expect(level.tiles[0]).toEqual({
      key: "10",
      href: "/classic/storyreader/cardStory/4/10",
      title: "First Light",
      contentKey: "card_prefix:10",
      imageUrl: "/storage/sekai-jp-assets/character/member_small/res001_no010/card_normal.webp"
    });
  });

  it("matches a card search against the name, case-insensitively", async () => {
    serveCollections({ gameCharacters: [] });
    mocks.fetchStoryCardsByCharacter.mockResolvedValue([
      { id: 10, name: "First Light" },
      { id: 11, name: "Second" }
    ]);
    const level = await loadSelectorLevel("cardStory", ["4"], {
      ...options,
      searchParams: new URLSearchParams("q=LIGHT")
    });
    expect(level.tiles.map((tile) => tile.key)).toEqual(["10"]);
  });

  it("lists a card's episodes in id order", async () => {
    serveCollections(characterTables);
    mocks.fetchStoryCardSummary.mockResolvedValue({ id: 250, name: "Prefix", characterId: 1 });
    mocks.fetchCardEpisodesByCardIds.mockResolvedValue([
      { id: 512, cardId: 250, title: "Part 2" },
      { id: 511, cardId: 250, title: "Part 1" },
      { id: 600, cardId: 251, title: "Other card" }
    ]);
    const level = await loadSelectorLevel("cardStory", ["1", "250"], options);
    expect(level.trail).toEqual(["Hoshino Ichika", "Prefix"]);
    expect(level.trailKeys).toEqual(["character_name:1", "card_prefix:250"]);
    expect(level.tiles).toEqual([
      {
        key: "511",
        href: "/classic/story-reader/jp/card/511",
        title: "Part 1",
        contentKey: "card_episode_title:Part 1"
      },
      expect.objectContaining({ key: "512" })
    ]);
  });

  it("throws not-found for a missing card or one of another character", async () => {
    serveCollections(characterTables);
    mocks.fetchCardEpisodesByCardIds.mockResolvedValue([]);
    mocks.fetchStoryCardSummary.mockResolvedValueOnce(null);
    await expect(loadSelectorLevel("cardStory", ["1", "250"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
    mocks.fetchStoryCardSummary.mockResolvedValueOnce({ id: 250, name: "P", characterId: 2 });
    await expect(loadSelectorLevel("cardStory", ["1", "250"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
  });
});

describe("area talk and special story selector levels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("orders areas as collaboration, spirit world, then reality world", async () => {
    serveCollections({
      areas: [
        { id: 1, name: "Shibuya", areaType: "reality_world" },
        { id: 5, name: "Stage", subName: "Sekai", areaType: "spirit_world" },
        {
          id: 12,
          name: "Collab",
          label: "collab",
          assetBundleName: "collab_a",
          areaType: "spirit_world"
        },
        { id: 13, name: "Labelled without asset", label: "x", areaType: "spirit_world" },
        { id: 2, areaType: "reality_world" }
      ]
    });
    const level = await loadSelectorLevel("areaTalk", [], options);
    expect(level.stretch).toBe(true);
    expect(level.tiles.map((tile) => [tile.key, tile.title])).toEqual([
      ["12", "Collab"],
      ["5", "Stage-Sekai"],
      ["1", "Shibuya"],
      ["2", "#2"]
    ]);
    expect(level.tiles[0]?.imageUrl).toBe(
      "/storage/sekai-jp-assets/worldmap/contents/collaboration/collab_a/img_worldmap_areas12.webp"
    );
    expect(level.tiles[1]).toMatchObject({
      href: "/classic/storyreader/areaTalk/5",
      contentKey: "area_name:5",
      imageUrl: "/storage/sekai-jp-assets/worldmap/contents/normal/img_worldmap_areas05.webp"
    });
    expect(level.tiles[2]?.imageUrl).toMatch(
      /worldmap\/contents\/normal\/worldmap_area\d\d\.webp$/
    );
  });

  it("leaves out a reality area's image when it has no worldmap sheet", async () => {
    serveCollections({
      areas: Array.from({ length: 40 }, (_, index) => ({
        id: index + 1,
        name: `Area ${index + 1}`,
        areaType: "reality_world"
      }))
    });
    const level = await loadSelectorLevel("areaTalk", [], options);
    expect(level.tiles.at(-1)?.imageUrl).toBeNull();
  });

  it("lists an area's talks by id with their game characters, and every character", async () => {
    serveCollections({
      areas: [{ id: 5, name: "Stage" }],
      actionSets: [
        { id: 41, areaId: 5, scenarioId: "s41" },
        { id: 40, areaId: 5, scenarioId: "s40", characterIds: [101, 999] }
      ],
      character2ds: [{ id: 101, characterType: "game_character", characterId: 2 }],
      gameCharacters: [
        { id: 2, givenName: "Saki" },
        { id: 1, firstName: "Hoshino", givenName: "Ichika" }
      ]
    });
    const level = await loadSelectorLevel("areaTalk", ["5"], options);
    expect(level.tiles).toEqual([
      {
        key: "40",
        href: "/classic/story-reader/jp/area-talk/40",
        avatars: [{ characterId: 2, url: "/chr_ts/chr_ts_2_g1.png" }]
      },
      { key: "41", href: "/classic/story-reader/jp/area-talk/41", avatars: [] }
    ]);
    expect(level.tileCharacters).toEqual({ "40": [2], "41": [] });
    expect(level.characterOptions?.map((option) => option.name)).toEqual([
      "Hoshino Ichika",
      "Saki"
    ]);
  });

  it("throws not-found for an unknown area", async () => {
    serveCollections({ areas: [] });
    await expect(loadSelectorLevel("areaTalk", ["5"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
  });

  it("lists special stories newest first", async () => {
    serveCollections({
      specialStories: [
        { id: 1, title: "Old", episodes: [] },
        { id: 2, title: "New", episodes: [] }
      ]
    });
    const level = await loadSelectorLevel("specialStory", [], options);
    expect(level.tiles).toEqual([
      { key: "2", href: "/classic/storyreader/specialStory/2", title: "New" },
      { key: "1", href: "/classic/storyreader/specialStory/1", title: "Old" }
    ]);
  });

  it("links a special story's episodes in order to the reader", async () => {
    serveCollections({
      specialStories: [
        {
          id: 2,
          title: "New",
          episodes: [
            { id: 22, episodeNo: 2, title: "B" },
            { id: 21, episodeNo: 1, title: "A" }
          ]
        }
      ]
    });
    const level = await loadSelectorLevel("specialStory", ["2"], options);
    expect(level.trail).toEqual(["New"]);
    expect(level.tiles).toEqual([
      { key: "21", href: "/classic/story-reader/jp/special/2-1", title: "A" },
      { key: "22", href: "/classic/story-reader/jp/special/2-2", title: "B" }
    ]);
  });

  it("throws not-found for an unknown special story", async () => {
    serveCollections({ specialStories: [] });
    await expect(loadSelectorLevel("specialStory", ["3"], options)).rejects.toBeInstanceOf(
      SelectorNotFoundError
    );
  });

  it("defaults the clock and the query", async () => {
    serveCollections({
      events: [
        { id: 1, name: "Past", startAt: Date.now() - 1000 },
        { id: 2, name: "Future", startAt: Date.now() + 1e9 }
      ],
      unitProfiles: []
    });
    const level = await loadSelectorLevel("eventStory", [], {
      kind: "text",
      region: "jp",
      fetch: vi.fn()
    });
    expect(level.tiles.map((tile) => tile.title)).toEqual(["Past"]);
  });
});

describe("buildReaderTrail", () => {
  const base = { kind: "text" as const, region: "jp" as const, fetch: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names an event chapter by id when its title is missing, and the episode by the story id", async () => {
    await expect(
      buildReaderTrail({ ...base, storyType: "event", storyId: "34-1" })
    ).resolves.toEqual([
      { label: "#34", href: "/classic/storyreader/eventStory/34?region=jp" },
      { label: "34-1" }
    ]);
  });

  it("links a unit story's unit and chapter", async () => {
    serveCollections({ unitProfiles: [{ unit: "street", unitName: "Vivid BAD SQUAD" }] });
    const trail = await buildReaderTrail({
      ...base,
      storyType: "unit",
      storyId: "street-2-1",
      chapterTitle: "Second",
      episodeTitle: "Ep 1"
    });
    expect(trail).toEqual([
      {
        label: "Vivid BAD SQUAD",
        href: "/classic/storyreader/unitStory/street?region=jp",
        contentKey: "unit_profile:street.name"
      },
      {
        label: "Second",
        href: "/classic/storyreader/unitStory/street/2?region=jp",
        contentKey: "unit_story_chapter_title:street-2"
      },
      { label: "Ep 1", contentKey: "unit_story_episode_title:street-2-1" }
    ]);
  });

  it("names a unit story's unit and chapter by code and number without titles", async () => {
    serveCollections({ unitProfiles: [] });
    const trail = await buildReaderTrail({ ...base, storyType: "unit", storyId: "street-2-1" });
    expect(trail).toEqual([
      expect.objectContaining({ label: "street" }),
      { label: "2", href: "/classic/storyreader/unitStory/street/2?region=jp" },
      { label: "street-2-1" }
    ]);
  });

  it.each(["character", "profile"])("names the character of a %s story", async (storyType) => {
    serveCollections({ gameCharacters: [{ id: 1, firstName: "Hoshino", givenName: "Ichika" }] });
    await expect(buildReaderTrail({ ...base, storyType, storyId: "1" })).resolves.toEqual([
      { label: "Hoshino Ichika", contentKey: "character_name:1" }
    ]);
  });

  it("shows only the episode of a card story without a source card", async () => {
    await expect(
      buildReaderTrail({ ...base, storyType: "card", storyId: "512", episodeTitle: "Side" })
    ).resolves.toEqual([{ label: "Side", contentKey: "card_episode_title:Side" }]);
    expect(mocks.fetchStoryCardSummary).not.toHaveBeenCalled();
  });

  it("shows only the episode when the source card has no character", async () => {
    mocks.fetchStoryCardSummary.mockResolvedValue(null);
    await expect(
      buildReaderTrail({ ...base, storyType: "card", storyId: "512", sourceId: 250 })
    ).resolves.toEqual([{ label: "512" }]);
  });

  it("links an area talk's area", async () => {
    serveCollections({
      actionSets: [{ id: 30, areaId: 5 }],
      areas: [{ id: 5, name: "Stage" }]
    });
    await expect(
      buildReaderTrail({ ...base, storyType: "area-talk", storyId: "30" })
    ).resolves.toEqual([
      {
        label: "Stage",
        href: "/classic/storyreader/areaTalk/5?region=jp",
        contentKey: "area_name:5"
      },
      { label: "30" }
    ]);
  });

  it("names an area talk by its id when its action set is unknown", async () => {
    serveCollections({ actionSets: [], areas: [] });
    await expect(
      buildReaderTrail({ ...base, storyType: "area-talk", storyId: "30" })
    ).resolves.toEqual([{ label: "30" }]);
  });

  it("links a special story", async () => {
    await expect(
      buildReaderTrail({
        ...base,
        storyType: "special",
        storyId: "2-1",
        chapterTitle: "New",
        episodeTitle: "A"
      })
    ).resolves.toEqual([
      { label: "New", href: "/classic/storyreader/specialStory/2?region=jp" },
      { label: "A" }
    ]);
    await expect(
      buildReaderTrail({ ...base, storyType: "special", storyId: "2-1" })
    ).resolves.toEqual([
      { label: "#2", href: "/classic/storyreader/specialStory/2?region=jp" },
      { label: "2-1" }
    ]);
  });

  it("shows only the episode of another story type", async () => {
    await expect(
      buildReaderTrail({ ...base, storyType: "live-talk", storyId: "8", episodeTitle: "Talk" })
    ).resolves.toEqual([{ label: "Talk" }]);
  });

  it("falls back to the episode when a lookup fails", async () => {
    mocks.fetchStoryCollection.mockRejectedValue(new Error("down"));
    await expect(
      buildReaderTrail({ ...base, storyType: "character", storyId: "1", episodeTitle: "Ep" })
    ).resolves.toEqual([{ label: "Ep" }]);
  });
});
