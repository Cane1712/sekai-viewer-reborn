import { describe, expect, it } from "vitest";
import { classicLeafStory, getLegacyRedirect } from "./legacy-routes";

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

describe("getLegacyRedirect", () => {
  it("moves the Live2D viewer, keeping the query", () => {
    expect(getLegacyRedirect("/l2d", "", () => "jp")).toEqual({
      location: "/live2d",
      personal: false
    });
    expect(getLegacyRedirect("/l2d/v2_01ichika", "?x=1", () => "jp")).toEqual({
      location: "/live2d/v2_01ichika?x=1",
      personal: false
    });
    expect(getLegacyRedirect("/l2d/a/b", "", () => "jp")).toBeNull();
  });

  it("carries a Live2D model id over as exactly one path segment", () => {
    const moved = (encodedId: string) => getLegacyRedirect(`/l2d/${encodedId}`, "?x=1", () => "jp");
    expect(moved("model%20one")?.location).toBe("/live2d/model%20one?x=1");
    expect(moved("a%2Fb")?.location).toBe("/live2d/a%2Fb?x=1");
    expect(moved("a%3Fb%23c")?.location).toBe("/live2d/a%3Fb%23c?x=1");
    expect(moved("%E3%83%9F%E3%82%AF")?.location).toBe("/live2d/%E3%83%9F%E3%82%AF?x=1");
    expect(moved("100%25")?.location).toBe("/live2d/100%25?x=1");
  });

  it("does not move a Live2D address whose id does not decode", () => {
    expect(getLegacyRedirect("/l2d/%", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/l2d/%E3%83", "", () => "jp")).toBeNull();
  });

  it("serves the selector pages and moves the content site's deep links", () => {
    expect(getLegacyRedirect("/storyreader", "?region=en", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/storyreader-live2d", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/storyreader/en/event/120-1", "", () => "jp")?.location).toBe(
      "/story-reader/en/event/120-1"
    );
    expect(getLegacyRedirect("/storyreader-live2d/jp/card/1234", "", () => "jp")?.location).toBe(
      "/live2d/story-reader/jp/card/1234"
    );
    expect(getLegacyRedirect("/storyreader/en/event", "", () => "jp")).toBeNull();
  });

  it("sends a selector leaf to the story in the asked or saved region", () => {
    expect(getLegacyRedirect("/storyreader/eventStory/120/1", "?region=tw", () => "jp")).toEqual({
      location: "/story-reader/tw/event/120-1?region=tw",
      personal: false
    });
    expect(getLegacyRedirect("/storyreader-live2d/eventStory/120/1", "", () => "en")).toEqual({
      location: "/live2d/story-reader/en/event/120-1",
      personal: true
    });
  });

  it("reads percent-encoded selector leaves like plain ones", () => {
    expect(getLegacyRedirect("/storyreader/eventStory/120/%31", "", () => "en")).toEqual({
      location: "/story-reader/en/event/120-1",
      personal: true
    });
    expect(
      getLegacyRedirect("/storyreader-live2d/%65ventStory/%31%32%30/1", "", () => "en")
    ).toEqual({
      location: "/live2d/story-reader/en/event/120-1",
      personal: true
    });
    expect(getLegacyRedirect("/storyreader/mysekaiTalk/%33", "", () => "en")?.location).toBe(
      "/story-reader/en/mysekai-talk/3"
    );
    expect(getLegacyRedirect("/storyreader/%65n/event/120-1", "", () => "jp")?.location).toBe(
      "/story-reader/en/event/120-1"
    );
  });

  it("does not move a story address with a segment that does not decode", () => {
    expect(getLegacyRedirect("/storyreader/eventStory/120/%", "", () => "en")).toBeNull();
    expect(getLegacyRedirect("/storyreader/eventStory/%E3%83/1", "", () => "en")).toBeNull();
    expect(getLegacyRedirect("/storyreader/eventStory/120/1%2F2", "", () => "en")).toBeNull();
  });

  it("serves a selector level as its own page", () => {
    expect(getLegacyRedirect("/storyreader/eventStory", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/storyreader/cardStory/1/4", "", () => "jp")).toBeNull();
    expect(
      getLegacyRedirect("/storyreader-live2d/unitStory/light_sound", "", () => "jp")
    ).toBeNull();
  });

  it("opens a MySekai talk in the text reader and serves the talk list", () => {
    expect(getLegacyRedirect("/storyreader/mysekaiTalk/12", "?region=en", () => "jp")).toEqual({
      location: "/story-reader/en/mysekai-talk/12?region=en",
      personal: false
    });
    expect(getLegacyRedirect("/storyreader/mysekaiTalk/3", "", () => "tw")).toEqual({
      location: "/story-reader/tw/mysekai-talk/3",
      personal: true
    });
    expect(getLegacyRedirect("/storyreader/mysekaiTalk", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/storyreader-live2d/mysekaiTalk", "", () => "jp")?.location).toBe(
      "/storyreader/mysekaiTalk"
    );
    expect(getLegacyRedirect("/storyreader/mysekaiTalk/x", "", () => "jp")).toBeNull();
  });

  it("sends the disabled live talk category to the selector", () => {
    expect(getLegacyRedirect("/storyreader/liveTalk", "", () => "jp")?.location).toBe(
      "/storyreader"
    );
  });

  it("leaves other paths alone and answers nothing for unknown ones", () => {
    expect(getLegacyRedirect("/live2d", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/chibi/x", "", () => "jp")).toBeNull();
    expect(getLegacyRedirect("/storyreader/nope", "", () => "jp")).toBeNull();
  });
});
