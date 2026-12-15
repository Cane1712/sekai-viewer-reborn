import { describe, expect, it } from "vitest";
import { regionSwitchTarget } from "./region-switch";

describe("regionSwitchTarget", () => {
  it("moves a reader to the same story in the new region, with the picker as fallback", () => {
    expect(regionSwitchTarget("/story-reader/jp/event/120-1", "", "en")).toEqual({
      kind: "story",
      path: "/story-reader/en/event/120-1",
      fallback: "/story-reader/event?region=en"
    });
    expect(regionSwitchTarget("/live2d/story-reader/jp/profile/1", "?a=1", "tw")).toEqual({
      kind: "story",
      path: "/live2d/story-reader/tw/profile/1?a=1",
      fallback: "/story-reader/unit?region=tw"
    });
  });

  it("sets `?region=` on the Live2D list and on pages that carry it", () => {
    expect(regionSwitchTarget("/live2d", "", "kr")).toEqual({
      kind: "query",
      href: "/live2d?region=kr"
    });
    expect(regionSwitchTarget("/storyreader/eventStory", "", "en")).toEqual({
      kind: "query",
      href: "/storyreader/eventStory?region=en"
    });
    expect(regionSwitchTarget("/storyreader-live2d/unitStory/idol", "", "tw")).toEqual({
      kind: "query",
      href: "/storyreader-live2d/unitStory/idol?region=tw"
    });
    expect(regionSwitchTarget("/story-reader/event", "?region=jp&q=a", "cn")).toEqual({
      kind: "query",
      href: "/story-reader/event?region=cn&q=a"
    });
  });

  it("leaves other pages where they are", () => {
    expect(regionSwitchTarget("/chibi", "", "en")).toEqual({ kind: "none" });
    expect(regionSwitchTarget("/live2d/abc", "", "en")).toEqual({ kind: "none" });
    expect(regionSwitchTarget("/story-reader/event", "", "en")).toEqual({ kind: "none" });
  });
});
