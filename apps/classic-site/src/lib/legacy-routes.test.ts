import { describe, expect, it } from "vitest";
import {
  classicLeafStory,
  getLegacyMediaRedirect,
  getLegacyToolRedirectPath,
  rerouteLegacyEndpoint,
  resolveTrackerRegion
} from "./legacy-routes";

const redirect = (path: string, preferred?: string): string | null => {
  const url = new URL(path, "https://tools.example");
  return getLegacyToolRedirectPath(url.pathname, url.searchParams, () => preferred);
};

describe("old tool addresses", () => {
  it("send classic's tracker to the region's tracker, naming the event as Reborn does", () => {
    expect(redirect("/eventtracker")).toBe("/tracker/jp");
    expect(redirect("/eventtracker/")).toBe("/tracker/jp");
    expect(redirect("/eventtracker?id=150&region=en")).toBe("/tracker/en?eventId=150");
    expect(redirect("/eventtracker", "kr")).toBe("/tracker/kr");
    // CN has no tracker data.
    expect(redirect("/eventtracker", "cn")).toBe("/tracker/jp");
    expect(redirect("/eventtracker?region=cn", "tw")).toBe("/tracker/tw");
  });

  it("send region trackers to the same region, keeping the query", () => {
    expect(redirect("/eventtracker/tw?id=12")).toBe("/tracker/tw?eventId=12");
    expect(redirect("/eventtracker/EN?eventId=3&x=1")).toBe("/tracker/en?eventId=3&x=1");
    expect(redirect("/eventtracker/xx")).toBe("/tracker/jp");
  });

  it("leave the query of the current tracker address as Reborn reads it", () => {
    expect(redirect("/tracker/jp?id=150&region=en&x=1")).toBeNull();
    expect(redirect("/tracker/jp?eventId=150")).toBeNull();
    expect(redirect("/tracker/jp")).toBeNull();
  });

  it("prefer an explicit `eventId` to a classic `id`", () => {
    expect(redirect("/eventtracker?id=12&eventId=34")).toBe("/tracker/jp?eventId=34");
  });

  it("send the classic recommender to Reborn's, keeping the query", () => {
    expect(redirect("/music_recommend")).toBe("/music-recommender");
    expect(redirect("/music_recommend?deckPower=1&mode=auto")).toBe(
      "/music-recommender?deckPower=1&mode=auto"
    );
  });

  it("read percent-encoded segments like plain ones", () => {
    expect(redirect("/eventtracker/%65n", "tw")).toBe("/tracker/en");
    expect(redirect("/%65venttracker?id=150")).toBe("/tracker/jp?eventId=150");
    expect(redirect("/music_%72ecommend")).toBe("/music-recommender");
  });

  it("read a decoded segment as one segment", () => {
    expect(redirect("/eventtracker/a%2Fb", "kr")).toBe("/tracker/kr");
    expect(redirect("/eventtracker/jp%2Fx")).toBe("/tracker/jp");
  });

  it("leave an address with a segment that does not decode alone", () => {
    expect(redirect("/eventtracker/%")).toBeNull();
    expect(redirect("/eventtracker/%E3%83")).toBeNull();
  });

  it("leave current addresses alone", () => {
    for (const path of ["/", "/event_calc", "/eventanalyzer", "/music-recommender", "/x"]) {
      expect(redirect(path)).toBeNull();
    }
  });
});

describe("old tracker endpoints", () => {
  it("reroute to the tracker's endpoints", () => {
    expect(rerouteLegacyEndpoint("/eventtracker/jp/graph")).toBe("/tracker/jp/graph");
    expect(rerouteLegacyEndpoint("/eventtracker/en/time/")).toBe("/tracker/en/time");
    expect(rerouteLegacyEndpoint("/eventtracker/jp/other")).toBeUndefined();
    expect(rerouteLegacyEndpoint("/eventtracker/jp")).toBeUndefined();
  });

  it("read percent-encoded segments like plain ones", () => {
    expect(rerouteLegacyEndpoint("/eventtracker/jp/%67raph")).toBe("/tracker/jp/graph");
    expect(rerouteLegacyEndpoint("/%65venttracker/%65n/time")).toBe("/tracker/en/time");
  });

  it("keep a decoded segment as one segment and skip one that does not decode", () => {
    expect(rerouteLegacyEndpoint("/eventtracker/a%2Fb/graph")).toBe("/tracker/a%2Fb/graph");
    expect(rerouteLegacyEndpoint("/eventtracker/jp/a%2Fgraph")).toBeUndefined();
    expect(rerouteLegacyEndpoint("/eventtracker/%/graph")).toBeUndefined();
    expect(rerouteLegacyEndpoint("/eventtracker/%E3%83/graph")).toBeUndefined();
  });
});

describe("resolveTrackerRegion", () => {
  it("takes the first tracker region, else JP", () => {
    expect(resolveTrackerRegion(null, " KR ", "en")).toBe("kr");
    expect(resolveTrackerRegion("cn", undefined)).toBe("jp");
  });
});

describe("classicLeafStory", () => {
  it("names one Reborn story per selector leaf", () => {
    expect(classicLeafStory("eventStory", ["120", "1"])).toEqual({
      storyType: "event",
      storyId: "120-1"
    });
    expect(classicLeafStory("unitStory", ["light_sound", "1", "3"])).toEqual({
      storyType: "unit",
      storyId: "light_sound-1-3"
    });
    expect(classicLeafStory("charaStory", ["57"])).toEqual({
      storyType: "character",
      storyId: "57"
    });
    expect(classicLeafStory("cardStory", ["1", "4", "1234"])).toEqual({
      storyType: "card",
      storyId: "1234"
    });
    expect(classicLeafStory("areaTalk", ["2", "510"])).toEqual({
      storyType: "area-talk",
      storyId: "510"
    });
    expect(classicLeafStory("specialStory", ["3", "2"])).toEqual({
      storyType: "special",
      storyId: "3-2"
    });
  });

  it("rejects segments of the wrong depth or shape", () => {
    expect(classicLeafStory("eventStory", ["120"])).toBeNull();
    expect(classicLeafStory("eventStory", ["120", "x"])).toBeNull();
    expect(classicLeafStory("unitStory", ["Light", "1", "3"])).toBeNull();
    expect(classicLeafStory("charaStory", ["1", "2"])).toBeNull();
  });
});

describe("getLegacyMediaRedirect", () => {
  it("moves the Live2D viewer, keeping the query", () => {
    expect(getLegacyMediaRedirect("/l2d", "", () => "jp")).toEqual({
      location: "/live2d",
      personal: false
    });
    expect(getLegacyMediaRedirect("/l2d/v2_01ichika", "?x=1", () => "jp")).toEqual({
      location: "/live2d/v2_01ichika?x=1",
      personal: false
    });
    expect(getLegacyMediaRedirect("/l2d/a/b", "", () => "jp")).toBeNull();
  });

  it("carries a Live2D model id over as exactly one path segment", () => {
    const moved = (encodedId: string) =>
      getLegacyMediaRedirect(`/l2d/${encodedId}`, "?x=1", () => "jp");
    expect(moved("model%20one")?.location).toBe("/live2d/model%20one?x=1");
    expect(moved("a%2Fb")?.location).toBe("/live2d/a%2Fb?x=1");
    expect(moved("a%3Fb%23c")?.location).toBe("/live2d/a%3Fb%23c?x=1");
    expect(moved("%E3%83%9F%E3%82%AF")?.location).toBe("/live2d/%E3%83%9F%E3%82%AF?x=1");
    expect(moved("100%25")?.location).toBe("/live2d/100%25?x=1");
  });

  it("does not move a Live2D address whose id does not decode", () => {
    expect(getLegacyMediaRedirect("/l2d/%", "", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/l2d/%E3%83", "", () => "jp")).toBeNull();
  });

  it("serves the selector pages and moves the content site's deep links", () => {
    expect(getLegacyMediaRedirect("/storyreader", "?region=en", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader-live2d", "", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader/en/event/120-1", "", () => "jp")?.location).toBe(
      "/story-reader/en/event/120-1"
    );
    expect(
      getLegacyMediaRedirect("/storyreader-live2d/jp/card/1234", "", () => "jp")?.location
    ).toBe("/live2d/story-reader/jp/card/1234");
    expect(getLegacyMediaRedirect("/storyreader/en/event", "", () => "jp")).toBeNull();
  });

  it("sends a selector leaf to the story in the asked or saved region", () => {
    expect(
      getLegacyMediaRedirect("/storyreader/eventStory/120/1", "?region=tw", () => "jp")
    ).toEqual({
      location: "/story-reader/tw/event/120-1?region=tw",
      personal: false
    });
    expect(getLegacyMediaRedirect("/storyreader-live2d/eventStory/120/1", "", () => "en")).toEqual({
      location: "/live2d/story-reader/en/event/120-1",
      personal: true
    });
  });

  it("reads percent-encoded selector leaves like plain ones", () => {
    expect(getLegacyMediaRedirect("/storyreader/eventStory/120/%31", "", () => "en")).toEqual({
      location: "/story-reader/en/event/120-1",
      personal: true
    });
    expect(
      getLegacyMediaRedirect("/storyreader-live2d/%65ventStory/%31%32%30/1", "", () => "en")
    ).toEqual({
      location: "/live2d/story-reader/en/event/120-1",
      personal: true
    });
    expect(getLegacyMediaRedirect("/storyreader/mysekaiTalk/%33", "", () => "en")?.location).toBe(
      "/story-reader/en/mysekai-talk/3"
    );
    expect(getLegacyMediaRedirect("/storyreader/%65n/event/120-1", "", () => "jp")?.location).toBe(
      "/story-reader/en/event/120-1"
    );
  });

  it("does not move a story address with a segment that does not decode", () => {
    expect(getLegacyMediaRedirect("/storyreader/eventStory/120/%", "", () => "en")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader/eventStory/%E3%83/1", "", () => "en")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader/eventStory/120/1%2F2", "", () => "en")).toBeNull();
  });

  it("serves a selector level as its own page", () => {
    expect(getLegacyMediaRedirect("/storyreader/eventStory", "", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader/cardStory/1/4", "", () => "jp")).toBeNull();
    expect(
      getLegacyMediaRedirect("/storyreader-live2d/unitStory/light_sound", "", () => "jp")
    ).toBeNull();
  });

  it("opens a MySekai talk in the text reader and serves the talk list", () => {
    expect(getLegacyMediaRedirect("/storyreader/mysekaiTalk/12", "?region=en", () => "jp")).toEqual(
      {
        location: "/story-reader/en/mysekai-talk/12?region=en",
        personal: false
      }
    );
    expect(getLegacyMediaRedirect("/storyreader/mysekaiTalk/3", "", () => "tw")).toEqual({
      location: "/story-reader/tw/mysekai-talk/3",
      personal: true
    });
    expect(getLegacyMediaRedirect("/storyreader/mysekaiTalk", "", () => "jp")).toBeNull();
    expect(
      getLegacyMediaRedirect("/storyreader-live2d/mysekaiTalk", "", () => "jp")?.location
    ).toBe("/storyreader/mysekaiTalk");
    expect(getLegacyMediaRedirect("/storyreader/mysekaiTalk/x", "", () => "jp")).toBeNull();
  });

  it("sends the disabled live talk category to the selector", () => {
    expect(getLegacyMediaRedirect("/storyreader/liveTalk", "", () => "jp")?.location).toBe(
      "/storyreader"
    );
  });

  it("leaves other paths alone and answers nothing for unknown ones", () => {
    expect(getLegacyMediaRedirect("/live2d", "", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/chibi/x", "", () => "jp")).toBeNull();
    expect(getLegacyMediaRedirect("/storyreader/nope", "", () => "jp")).toBeNull();
  });
});

describe("old tool addresses without a saved-region reader", () => {
  it("send the tracker to the default region", () => {
    expect(getLegacyToolRedirectPath("/eventtracker", new URLSearchParams())).toBe("/tracker/jp");
  });
});
