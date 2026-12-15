import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchStoryCollection: vi.fn(),
  fetchEventStoriesByEvent: vi.fn(),
  buildReaderTrail: vi.fn(async (): Promise<unknown[]> => [{ label: "trail" }]),
  loadReleaseConditionSentence: vi.fn(async (): Promise<string | null> => null)
}));

vi.mock("#media-lab/lib/story/master-data-client.server.js", () => ({
  fetchStoryCollection: mocks.fetchStoryCollection,
  fetchEventStoriesByEvent: mocks.fetchEventStoriesByEvent
}));
vi.mock("#classic/server/story/classic-selector.server.js", () => ({
  buildReaderTrail: mocks.buildReaderTrail
}));
vi.mock("#classic/server/story/release-condition.server.js", () => ({
  loadReleaseConditionSentence: mocks.loadReleaseConditionSentence
}));

const { loadReaderExtras } = await import("./reader-extras.server.js");

const fetch = vi.fn() as unknown as typeof globalThis.fetch;

const load = (storyType: string, storyId: string, extra: Record<string, unknown> = {}) =>
  loadReaderExtras({
    kind: "text",
    identity: { region: "jp", storyType, storyId },
    fetch,
    ...extra
  });

const serve = (tables: Record<string, unknown[]>): void => {
  mocks.fetchStoryCollection.mockImplementation(async (_region: string, name: string) => {
    if (!(name in tables)) throw new Error(`unexpected collection ${name}`);
    return tables[name];
  });
};

const unitStories = [
  {
    unit: "street",
    chapters: [
      {
        chapterNo: 1,
        title: "Ch1",
        episodes: [
          { episodeNo: 1, title: "A", releaseConditionId: 11 },
          { episodeNo: 2, title: "B", releaseConditionId: 12 },
          { episodeNo: 3, title: "C" }
        ]
      }
    ]
  }
];

describe("loadReaderExtras", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads a unit episode's unlock condition and neighbours", async () => {
    serve({ unitStories });
    mocks.loadReleaseConditionSentence.mockResolvedValueOnce("Clear chapter 1");
    const extras = await load("unit", "street-1-2", {
      story: { chapterTitle: "Ch1", episodeTitle: "B" }
    });
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", 12, { fetch });
    expect(extras).toEqual({
      trail: [{ label: "trail" }],
      releaseCondition: "Clear chapter 1",
      titleKeys: {
        chapter: "unit_story_chapter_title:street-1",
        episode: "unit_story_episode_title:street-1-2"
      },
      neighbors: {
        previous: { storyId: "street-1-1", title: "Ch1 · A" },
        next: { storyId: "street-1-3", title: "Ch1 · C" }
      }
    });
    expect(mocks.buildReaderTrail).toHaveBeenCalledWith({
      kind: "text",
      region: "jp",
      storyType: "unit",
      storyId: "street-1-2",
      chapterTitle: "Ch1",
      episodeTitle: "B",
      sourceId: undefined,
      episodeTitleKey: undefined,
      fetch
    });
  });

  it("has no unlock condition for an unknown unit episode", async () => {
    serve({ unitStories });
    await load("unit", "nobody-1-1");
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", undefined, { fetch });
  });

  it("keys an event episode's title by the event story and passes it to the trail", async () => {
    mocks.fetchEventStoriesByEvent.mockResolvedValue([
      {
        id: 90,
        eventId: 34,
        eventStoryEpisodes: [
          { episodeNo: 1, title: "One", releaseConditionId: 5 },
          { episodeNo: 2, title: "Two" }
        ]
      }
    ]);
    const extras = await load("event", "34-1", { story: { episodeTitle: "One" } });
    expect(mocks.fetchEventStoriesByEvent).toHaveBeenCalledWith("jp", 34, { fetch });
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", 5, { fetch });
    expect(mocks.buildReaderTrail).toHaveBeenCalledWith(
      expect.objectContaining({ episodeTitleKey: "event_story_episode_title:90-1" })
    );
    expect(extras.titleKeys).toEqual({ episode: "event_story_episode_title:90-1" });
    expect(extras.neighbors).toEqual({
      previous: null,
      next: { storyId: "34-2", title: "2 - Two" }
    });
  });

  it("has no title key for an event without stories", async () => {
    mocks.fetchEventStoriesByEvent.mockResolvedValue([]);
    const extras = await load("event", "34-1", { story: { episodeTitle: "One" } });
    expect(extras.titleKeys).toEqual({});
    expect(extras.neighbors).toEqual({ previous: null, next: null });
  });

  it("reads a card episode's unlock condition and the card's other episodes", async () => {
    serve({
      cardEpisodes: [
        { id: 511, cardId: 250, title: "Part 1", releaseConditionId: 7 },
        { id: 512, cardId: 250, title: "Part 2" }
      ]
    });
    const extras = await load("card", "511", { sourceId: 250 });
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", 7, { fetch });
    expect(mocks.buildReaderTrail).toHaveBeenCalledWith(expect.objectContaining({ sourceId: 250 }));
    expect(extras.neighbors).toEqual({
      previous: null,
      next: { storyId: "512", title: "Part 2" }
    });
  });

  it("finds the neighbours of a special story", async () => {
    serve({
      specialStories: [
        {
          id: 2,
          episodes: [
            { episodeNo: 1, title: "A" },
            { episodeNo: 2, title: "B" }
          ]
        }
      ]
    });
    const extras = await load("special", "2-2");
    expect(extras.neighbors).toEqual({ previous: { storyId: "2-1", title: "A" }, next: null });
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", undefined, { fetch });
  });

  it("finds the neighbouring characters of a character story", async () => {
    serve({ characterProfiles: [{ characterId: 2 }, { characterId: 1 }, { characterId: 3 }] });
    const extras = await load("character", "2");
    expect(extras.neighbors).toEqual({
      previous: { storyId: "1", title: "" },
      next: { storyId: "3", title: "" }
    });
  });

  it("finds the neighbouring talks of an area talk", async () => {
    serve({
      actionSets: [
        { id: 30, areaId: 5, scenarioId: "a" },
        { id: 31, areaId: 5, scenarioId: "b" }
      ]
    });
    const extras = await load("area-talk", "31");
    expect(extras.neighbors).toEqual({ previous: { storyId: "30", title: "#30" }, next: null });
  });

  it("has no neighbours for a story type without a list", async () => {
    const extras = await load("profile", "1");
    expect(mocks.fetchStoryCollection).not.toHaveBeenCalled();
    expect(extras.neighbors).toBeNull();
    expect(extras.titleKeys).toEqual({});
  });

  it("keeps Reborn's neighbours when it found some", async () => {
    serve({ unitStories });
    const neighbors = { previous: null, next: { storyId: "x", title: "Reborn" } };
    const extras = await load("unit", "street-1-2", { neighbors });
    expect(extras.neighbors).toBe(neighbors);
  });

  it("resolves its own neighbours when Reborn found none", async () => {
    serve({ unitStories });
    const extras = await load("unit", "street-1-3", {
      neighbors: { previous: null, next: null }
    });
    expect(extras.neighbors?.previous).toEqual({ storyId: "street-1-2", title: "Ch1 · B" });
  });

  it("still builds the trail when the collections cannot be read", async () => {
    mocks.fetchStoryCollection.mockRejectedValue(new Error("down"));
    const extras = await load("card", "511");
    expect(extras.trail).toEqual([{ label: "trail" }]);
    expect(extras.neighbors).toBeNull();
    expect(mocks.loadReleaseConditionSentence).toHaveBeenCalledWith("jp", undefined, { fetch });
  });
});
