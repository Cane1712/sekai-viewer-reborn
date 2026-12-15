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

vi.mock("#lib/story/master-data-client.server.js", () => mocks);
vi.mock("#classic/server/story/master-data-extras.server.js", () => mocks);
vi.mock("#lib/story/story-resolver.server.js", () => ({ getStoryAssetBase: () => "/storage" }));

import {
  buildReaderTrail,
  loadSelectorLevel,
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
