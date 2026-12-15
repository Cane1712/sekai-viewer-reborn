import { describe, expect, it } from "vitest";
import {
  getCardStoryReaderHref,
  getCharacterStoryReaderHref,
  getEventHref,
  getEventStoryReaderHref,
  getEventTrackerHref,
  getEventTrackerSiteHref,
  getMusicRecommenderHref,
  getStoryReaderHref,
  getStorySourceHref
} from "./site-links";

describe("story reader links", () => {
  it("open the story picker under the base path", () => {
    expect(getStoryReaderHref()).toBe("/classic/story-reader");
  });

  it("open an event's first episode", () => {
    expect(getEventStoryReaderHref("jp", "120")).toBe("/classic/story-reader/jp/event/120-1");
  });

  it("open a card episode and a character profile", () => {
    expect(getCardStoryReaderHref("en", "901")).toBe("/classic/story-reader/en/card/901");
    expect(getCharacterStoryReaderHref("tw", "21")).toBe("/classic/story-reader/tw/character/21");
  });

  it("are hidden for ids that are not master data ids", () => {
    for (const id of ["", "0", "012", "-1", "1.5", "abc"]) {
      expect(getEventStoryReaderHref("jp", id), id).toBeNull();
      expect(getCardStoryReaderHref("jp", id), id).toBeNull();
      expect(getCharacterStoryReaderHref("jp", id), id).toBeNull();
    }
  });
});

describe("tracker links", () => {
  it("open the region's tracker", () => {
    for (const region of ["jp", "tw", "en", "kr"] as const) {
      expect(getEventTrackerSiteHref(region)).toBe(`/classic/tracker/${region}`);
    }
  });

  it("are hidden for CN, which the tracker has no data for", () => {
    expect(getEventTrackerSiteHref("cn")).toBeNull();
    expect(getEventTrackerHref("cn", "150")).toBeNull();
  });

  it("name the event in the query", () => {
    expect(getEventTrackerHref("en", "150")).toBe("/classic/tracker/en?eventId=150");
    expect(getEventTrackerHref("jp", "a&b")).toBe("/classic/tracker/jp?eventId=a%26b");
  });
});

it("links the music recommender under the base path", () => {
  expect(getMusicRecommenderHref()).toBe("/classic/music-recommender");
});

describe("getEventHref", () => {
  it("opens a tracked event's detail page", () => {
    expect(getEventHref("jp", 150)).toBe("/classic/event/jp/150");
  });

  it("is hidden without a usable event id", () => {
    for (const id of [null, 0, -3, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(getEventHref("jp", id), String(id)).toBeNull();
    }
  });
});

describe("getStorySourceHref", () => {
  it("opens the event, card or character page a story belongs to", () => {
    expect(getStorySourceHref("jp", { kind: "event", id: 12 })).toBe("/classic/event/jp/12");
    expect(getStorySourceHref("en", { kind: "card", id: 300 })).toBe("/classic/card/en/300");
    expect(getStorySourceHref("kr", { kind: "character", id: 5 })).toBe("/classic/character/kr/5");
  });

  it("is hidden for a story without a source or with an unusable id", () => {
    expect(getStorySourceHref("jp", undefined)).toBeNull();
    expect(getStorySourceHref("jp", { kind: "card", id: 0 })).toBeNull();
  });
});
