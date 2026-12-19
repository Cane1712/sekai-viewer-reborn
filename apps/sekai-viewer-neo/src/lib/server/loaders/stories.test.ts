import type { Json, MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { loadStory } from "./stories.js";

/** A fake API answering by exact path; it records each request. */
const fakeApi = (answers: Record<string, Json>) => {
  const calls: { path: string; params: unknown }[] = [];
  const api: MasterApi = {
    get: (path, params) => {
      calls.push({ path, params });
      const answer = answers[path];
      return answer ? Promise.resolve(answer) : Promise.reject(new Error(`unexpected ${path}`));
    }
  };
  return { api, calls };
};

const status = async (promise: Promise<unknown>): Promise<number | undefined> => {
  try {
    await promise;
  } catch (error) {
    return (error as { status?: number }).status;
  }
  return undefined;
};

const eventAnswers = (episodes: Json[] = []): Record<string, Json> => ({
  "eventStories/jp/list": {
    items: [
      { eventId: 9, assetbundleName: "other" },
      { eventId: 5, assetbundleName: "event_5", eventStoryEpisodes: episodes }
    ]
  },
  "events/jp/5": { id: 5, name: "Event Five" }
});

describe("loadStory event", () => {
  const episodes = [
    { episodeNo: 2, title: "Second", scenarioId: "sc_2" },
    { episodeNo: 1, title: "First", scenarioId: "sc_1" },
    { title: "No number", scenarioId: "sc_x" },
    { episodeNo: 3 }
  ];

  it("lists the chapters in order and names the scenario of the chosen one", async () => {
    const { api, calls } = fakeApi(eventAnswers(episodes));
    const story = await loadStory(api, "jp", "event", "5-2");

    expect(calls.map((call) => call.path).sort()).toEqual(["eventStories/jp/list", "events/jp/5"]);
    expect(calls.find((call) => call.path === "eventStories/jp/list")?.params).toEqual({
      event_id: 5,
      page_size: 10
    });
    expect(story.kind).toBe("event");
    expect(story.source).toEqual({
      kind: "event",
      id: 5,
      title: "Event Five",
      href: "/event/jp/5"
    });
    expect(story.chapters.map((chapter) => [chapter.no, chapter.title])).toEqual([
      [0, "No number"],
      [1, "First"],
      [2, "Second"],
      [3, ""]
    ]);
    expect(story.chapters[2]).toEqual({
      no: 2,
      title: "Second",
      path: "/story/jp/event/5-2",
      readingKey: "event/5/2"
    });
    expect(story.index).toBe(2);
    expect(story.chapter).toBe(story.chapters[2]);
    expect(story.scenarioPath).toBe("event_story/event_5/scenario/sc_2.asset");
    expect(story.mc).toBeNull();
  });

  it("is a 404 for a bad key, a missing story, or a missing episode", async () => {
    const { api } = fakeApi(eventAnswers(episodes));
    expect(await status(loadStory(api, "jp", "event", "5"))).toBe(404);
    expect(await status(loadStory(api, "jp", "nope", "5-1"))).toBe(404);
    expect(await status(loadStory(api, "jp", "event", "5-9"))).toBe(404);
    // an episode of event 6: no story for it in the list
    const none = fakeApi({
      "eventStories/jp/list": { items: [] },
      "events/jp/6": { id: 6 }
    });
    expect(await status(loadStory(none.api, "jp", "event", "6-1"))).toBe(404);
    // a story without an asset bundle
    const noBundle = fakeApi({
      "eventStories/jp/list": { items: [{ eventId: 6, eventStoryEpisodes: [] }] },
      "events/jp/6": { id: 6 }
    });
    expect(await status(loadStory(noBundle.api, "jp", "event", "6-1"))).toBe(404);
  });
});

describe("loadStory card", () => {
  const card = { id: 100, prefix: "Prefix", assetbundleName: "res100_no001" };
  const cardEpisodes = [
    { id: 201, cardId: 100, seq: 2, title: "Part two", scenarioId: "sc_b" },
    { id: 200, cardId: 100, seq: 1, title: "Part one", scenarioId: "sc_a", assetbundleName: "own" }
  ];

  it("reads a card's part by card ID", async () => {
    const { api, calls } = fakeApi({
      "cardEpisodes/jp/list": { items: cardEpisodes },
      "cards/jp/100": card
    });
    const story = await loadStory(api, "jp", "card", "100-2");

    expect(calls[0]).toEqual({
      path: "cardEpisodes/jp/list",
      params: { card_id: 100, page_size: 10 }
    });
    expect(story.source).toEqual({
      kind: "card",
      id: 100,
      title: "Prefix",
      href: "/card/jp/100"
    });
    expect(story.chapters.map((chapter) => [chapter.no, chapter.title])).toEqual([
      [1, "Part one"],
      [2, "Part two"]
    ]);
    expect(story.index).toBe(1);
    expect(story.scenarioPath).toBe("character/member/res100_no001/sc_b.asset");
  });

  it("prefers the episode's own bundle and EN's folder", async () => {
    const { api } = fakeApi({
      "cardEpisodes/en/list": { items: cardEpisodes },
      "cards/en/100": card
    });
    const story = await loadStory(api, "en", "card", "100-1");
    expect(story.scenarioPath).toBe("character/member_scenario/own/sc_a.asset");
  });

  it("finds the card of a card episode ID in batches of 45 candidate cards", async () => {
    const calls: Record<string, unknown>[] = [];
    const api: MasterApi = {
      get: (path, params) => {
        if (path === "cards/jp/100") return Promise.resolve(card);
        calls.push({ ...params });
        return Promise.resolve({ items: calls.length === 1 ? cardEpisodes : [] });
      }
    };
    // candidates 100..165 = 66 cards: two batches
    const story = await loadStory(api, "jp", "card", "201");

    expect(calls).toHaveLength(2);
    const first = String(calls[0]?.card_id).split(",");
    const second = String(calls[1]?.card_id).split(",");
    expect(first).toHaveLength(45);
    expect(first[0]).toBe("101");
    expect(second.at(-1)).toBe("165");
    expect(calls[0]?.page_size).toBe(100);
    expect(story.index).toBe(1);
    expect(story.source.id).toBe(100);
  });

  it("is a 404 when the episode belongs to no card, has no scenario or no bundle", async () => {
    const lost = fakeApi({ "cardEpisodes/jp/list": { items: [] } });
    expect(await status(loadStory(lost.api, "jp", "card", "999"))).toBe(404);

    const noPart = fakeApi({ "cardEpisodes/jp/list": { items: [cardEpisodes[0]!] } });
    expect(await status(loadStory(noPart.api, "jp", "card", "100-2"))).toBe(404);

    const noScenario = fakeApi({
      "cardEpisodes/jp/list": { items: [{ id: 1, cardId: 100, seq: 1 }] }
    });
    expect(await status(loadStory(noScenario.api, "jp", "card", "100-1"))).toBe(404);

    const noBundle = fakeApi({
      "cardEpisodes/jp/list": { items: [{ id: 1, cardId: 100, seq: 1, scenarioId: "s" }] },
      "cards/jp/100": { id: 100 }
    });
    expect(await status(loadStory(noBundle.api, "jp", "card", "100-1"))).toBe(404);
  });
});

describe("loadStory unit", () => {
  const stories = {
    items: [
      { chapters: [{ id: 1, assetbundleName: "a" }] },
      {
        chapters: [
          {
            id: 7,
            title: "Chapter",
            assetbundleName: "unit_7",
            episodes: [
              { episodeNo: 2, episodeNoLabel: "Ep2", title: "Ep2", scenarioId: "s2" },
              { episodeNo: 1, episodeNoLabel: "Ep1", title: "Opening", scenarioId: "s1" },
              { episodeNo: 3, scenarioId: "s3" }
            ]
          }
        ]
      }
    ]
  };

  it("joins the label and title once and names the scenario", async () => {
    const { api, calls } = fakeApi({ "unitStories/jp/list": stories });
    const story = await loadStory(api, "jp", "unit", "7-1");

    expect(calls[0]?.params).toEqual({ page_size: 100 });
    expect(story.source).toEqual({ kind: "unit", id: 7, title: "Chapter", href: null });
    expect(story.chapters.map((chapter) => chapter.title)).toEqual(["Ep1 Opening", "Ep2", ""]);
    expect(story.scenarioPath).toBe("scenario/unitstory/unit_7/s1.asset");
  });

  it("is a 404 for an unknown chapter or episode", async () => {
    const { api } = fakeApi({ "unitStories/jp/list": stories });
    expect(await status(loadStory(api, "jp", "unit", "8-1"))).toBe(404);
    expect(await status(loadStory(api, "jp", "unit", "1-1"))).toBe(404);
    expect(await status(loadStory(api, "jp", "unit", "7-9"))).toBe(404);
  });
});

describe("loadStory character", () => {
  const answers = {
    "characterProfiles/jp/list": {
      items: [{ characterId: 1 }, { characterId: 2, scenarioId: "profile_2" }]
    }
  };

  it("reads the self-introduction as a single chapter", async () => {
    const { api, calls } = fakeApi(answers);
    const story = await loadStory(api, "jp", "character", "2");

    expect(calls[0]?.params).toEqual({ page_size: 100 });
    expect(story.source).toEqual({ kind: "character", id: 2, title: null, href: null });
    expect(story.chapters).toEqual([
      { no: 1, title: "", path: "/story/jp/character/2", readingKey: "character/2/1" }
    ]);
    expect(story.scenarioPath).toBe("scenario/profile/profile_2.asset");
  });

  it("is a 404 for a character without a scenario", async () => {
    const { api } = fakeApi(answers);
    expect(await status(loadStory(api, "jp", "character", "1"))).toBe(404);
    expect(await status(loadStory(api, "jp", "character", "9"))).toBe(404);
  });
});

describe("loadStory live", () => {
  const answers = {
    "virtualLives/jp/3": { id: 3, name: "Live" },
    "virtualLives/jp/3/setlists": {
      items: [
        { id: 12, seq: 3, virtualLiveSetlistType: "mc_timeline", assetbundleName: "mc_b" },
        { id: 10, seq: 1, virtualLiveSetlistType: "music", musicId: 1 },
        { id: 11, seq: 2, virtualLiveSetlistType: "mc", assetbundleName: "mc_a" }
      ]
    }
  };

  it("numbers the MC parts in setlist order", async () => {
    const { api } = fakeApi(answers);
    const story = await loadStory(api, "jp", "live", "3-2");

    expect(story.source).toEqual({ kind: "live", id: 3, title: "Live", href: "/live/jp/3" });
    expect(story.chapters.map((chapter) => chapter.path)).toEqual([
      "/story/jp/live/3-1",
      "/story/jp/live/3-2"
    ]);
    expect(story.mc).toEqual({ format: "timeline", assetBundleName: "mc_b" });
    expect(story.scenarioPath).toBe("virtual_live/mc/timeline/mc_b/mc_b.playable");
  });

  it("is a 404 past the last MC part", async () => {
    const { api } = fakeApi(answers);
    expect(await status(loadStory(api, "jp", "live", "3-3"))).toBe(404);
  });
});
