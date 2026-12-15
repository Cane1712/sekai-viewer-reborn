import { describe, expect, it } from "vitest";
import {
  askedRegion,
  classicLeafStory,
  isCategoryEnabled,
  isClassicSelectorLevel,
  readerHref,
  readerTitleKeys,
  selectorCrumbs,
  selectorHref,
  storyTypeCategory
} from "#classic/story/classic-story.js";

describe("classic story paths", () => {
  it("maps classic leaf paths to canonical story ids", () => {
    expect(classicLeafStory("eventStory", ["120", "1"])).toEqual({
      storyType: "event",
      storyId: "120-1"
    });
    expect(classicLeafStory("unitStory", ["idol", "1", "2"])).toEqual({
      storyType: "unit",
      storyId: "idol-1-2"
    });
    expect(classicLeafStory("charaStory", ["5"])).toEqual({ storyType: "character", storyId: "5" });
    expect(classicLeafStory("cardStory", ["1", "1", "2"])).toEqual({
      storyType: "card",
      storyId: "2"
    });
    expect(classicLeafStory("areaTalk", ["3", "17"])).toEqual({
      storyType: "area-talk",
      storyId: "17"
    });
    expect(classicLeafStory("specialStory", ["72", "1"])).toEqual({
      storyType: "special",
      storyId: "72-1"
    });
  });

  it("rejects malformed or partial leaf paths", () => {
    expect(classicLeafStory("eventStory", ["120"])).toBeNull();
    expect(classicLeafStory("eventStory", ["x", "1"])).toBeNull();
    expect(classicLeafStory("unitStory", ["../x", "1", "1"])).toBeNull();
  });

  it("accepts only selector levels shorter than the leaf", () => {
    expect(isClassicSelectorLevel("unitStory", [])).toBe(true);
    expect(isClassicSelectorLevel("unitStory", ["idol", "1"])).toBe(true);
    expect(isClassicSelectorLevel("unitStory", ["1"])).toBe(false);
    expect(isClassicSelectorLevel("charaStory", ["1"])).toBe(false);
    expect(isClassicSelectorLevel("cardStory", ["1", "x"])).toBe(false);
  });

  it("builds selector and reader addresses for both readers", () => {
    expect(selectorHref("text")).toBe("/classic/storyreader");
    expect(selectorHref("live2d", "cardStory", 1, 2)).toBe(
      "/classic/storyreader-live2d/cardStory/1/2"
    );
    expect(readerHref("text", "en", "event", "1-1")).toBe("/classic/story-reader/en/event/1-1");
    expect(storyTypeCategory("profile")).toBe("charaStory");
    expect(storyTypeCategory("area-talk")).toBe("areaTalk");
    expect(storyTypeCategory("mysekai-talk")).toBe("mysekaiTalk");
    expect(readerHref("text", "jp", "mysekai-talk", "3")).toBe(
      "/classic/story-reader/jp/mysekai-talk/3"
    );
  });

  it("enables MySekai talk in the text reader only, and live talk nowhere", () => {
    expect(isCategoryEnabled("text", "mysekaiTalk")).toBe(true);
    expect(isCategoryEnabled("live2d", "mysekaiTalk")).toBe(false);
    expect(isCategoryEnabled("text", "liveTalk")).toBe(false);
    expect(isCategoryEnabled("live2d", "eventStory")).toBe(true);
  });

  it("names each drill-down crumb and links it to its level", () => {
    expect(
      selectorCrumbs({
        kind: "text",
        rootLabel: "Story Reader",
        category: "unitStory",
        categoryLabel: "Unit Stories",
        segments: ["idol", "1"],
        trail: ["MORE MORE JUMP!", "Chapter 1"]
      })
    ).toEqual([
      { label: "Story Reader", href: "/classic/storyreader" },
      { label: "Unit Stories", href: "/classic/storyreader/unitStory" },
      { label: "MORE MORE JUMP!", href: "/classic/storyreader/unitStory/idol" },
      { label: "Chapter 1", href: "/classic/storyreader/unitStory/idol/1" }
    ]);
  });

  it("keeps a region in every crumb link", () => {
    expect(
      selectorCrumbs({
        kind: "live2d",
        rootLabel: "Story Reader",
        category: "eventStory",
        segments: ["34"],
        region: "en"
      }).map((crumb) => crumb.href)
    ).toEqual([
      "/classic/storyreader-live2d?region=en",
      "/classic/storyreader-live2d/eventStory?region=en",
      "/classic/storyreader-live2d/eventStory/34?region=en"
    ]);
  });

  it("reads the asked region, normalised, only when the query names one", () => {
    expect(askedRegion(new URLSearchParams("region=EN"))).toBe("en");
    expect(askedRegion(new URLSearchParams("q=x"))).toBeUndefined();
  });
});

describe("reader title translation keys", () => {
  it("uses the event story's key for an event episode", () => {
    expect(
      readerTitleKeys({
        storyType: "event",
        storyId: "34-1",
        chapterTitle: "Event",
        episodeTitle: "EP1",
        episodeTitleKey: "event_story_episode_title:1-1"
      })
    ).toEqual({ episode: "event_story_episode_title:1-1" });
  });

  it("keys a unit story's chapter and episode and a card story's episode", () => {
    expect(
      readerTitleKeys({
        storyType: "unit",
        storyId: "light_sound-1-2",
        chapterTitle: "Chapter",
        episodeTitle: "Episode"
      })
    ).toEqual({
      chapter: "unit_story_chapter_title:light_sound-1",
      episode: "unit_story_episode_title:light_sound-1-2"
    });
    expect(readerTitleKeys({ storyType: "card", storyId: "5", episodeTitle: "Side" })).toEqual({
      episode: "card_episode_title:Side"
    });
  });

  it("has no keys for titles classic does not translate or that are missing", () => {
    expect(readerTitleKeys({ storyType: "special", storyId: "2-1", episodeTitle: "x" })).toEqual(
      {}
    );
    expect(readerTitleKeys({ storyType: "event", storyId: "34-1" })).toEqual({});
  });
});
