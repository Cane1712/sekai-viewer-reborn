import { describe, expect, it } from "vitest";
import {
  consumeRegionChange,
  markRegionChanged,
  parseRegionPath,
  regionChangeTarget,
  regionSwitchHref,
  regionSwitchTarget,
  swapRegionInPath
} from "./region-switch";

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

describe("regionChangeTarget", () => {
  const change = (path: string, region: "jp" | "en" | "tw" | "kr" | "cn", routeId: string) =>
    regionChangeTarget(new URL(path, "https://viewer.example"), region, routeId, "/classic");

  it("swaps the region in a content page's path, keeping the query", () => {
    expect(change("/classic/card/jp/12?x=1", "en", "/(classic)/card/[region]/[id]")).toEqual({
      kind: "goto",
      href: "/classic/card/en/12?x=1",
      replace: false
    });
  });

  it("moves the tracker to the new region's tracker", () => {
    expect(change("/classic/tracker/jp?eventId=3", "tw", "/(classic)/tracker/[region]")).toEqual({
      kind: "goto",
      href: "/classic/tracker/tw",
      replace: false
    });
  });

  it("checks a story reader before moving it, with the picker as fallback", () => {
    expect(
      change(
        "/classic/story-reader/jp/event/120-1",
        "en",
        "/(classic)/story-reader/[region]/[storyType]/[storyId]"
      )
    ).toEqual({
      kind: "story",
      href: "/classic/story-reader/en/event/120-1",
      fallback: "/classic/story-reader/event?region=en"
    });
  });

  it("replaces a media lab page's `?region=`", () => {
    expect(change("/classic/live2d", "kr", "/(classic)/live2d")).toEqual({
      kind: "goto",
      href: "/classic/live2d?region=kr",
      replace: true
    });
  });

  it("reloads the data of a page without a region", () => {
    expect(change("/classic/settings", "en", "/(classic)/settings")).toEqual({ kind: "reload" });
    expect(change("/classic/eventanalyzer", "en", "/(classic)/eventanalyzer")).toEqual({
      kind: "reload"
    });
    expect(change("/classic/chibi", "en", "/(classic)/chibi")).toEqual({ kind: "reload" });
  });
});

describe("region paths", () => {
  it("split a region route into its prefix, region and the rest", () => {
    expect(parseRegionPath("/mysekai/fixture/jp/12")).toEqual({
      prefix: "/mysekai/fixture",
      region: "jp",
      rest: ["12"]
    });
  });

  it("are not read without a supported region segment", () => {
    expect(parseRegionPath("/cards/xx")).toBeNull();
    expect(parseRegionPath("/cards/")).toBeNull();
    expect(parseRegionPath("/settings")).toBeNull();
    expect(swapRegionInPath("/settings", "en")).toBeNull();
  });
});

describe("regionSwitchHref", () => {
  const href = (path: string, region: "jp" | "en", routeId: string | null) =>
    regionSwitchHref(new URL(path, "https://viewer.example"), region, routeId, "/classic");

  it("stays on a page already in the chosen region", () => {
    expect(href("/classic/cards/jp?x=1", "jp", "/(classic)/cards/[region]")).toBeNull();
  });

  it("sets `?region=` on the home page, which Reborn keys by the query", () => {
    const target = new URL(href("/classic/", "en", "/(classic)")!, "https://viewer.example");
    expect(target.pathname).toBe("/classic/");
    expect(target.searchParams.get("region")).toBe("en");
  });

  it("has nowhere to go for a page without a region", () => {
    expect(href("/classic/settings", "en", "/(classic)/settings")).toBeNull();
  });
});

describe("a region chosen on the Settings page", () => {
  it("is reported once, then no longer", () => {
    expect(consumeRegionChange()).toBeNull();
    markRegionChanged("tw");
    expect(consumeRegionChange()).toBe("tw");
    expect(consumeRegionChange()).toBeNull();
  });

  it("reports only the latest choice", () => {
    markRegionChanged("en");
    markRegionChanged("kr");
    expect(consumeRegionChange()).toBe("kr");
  });
});
