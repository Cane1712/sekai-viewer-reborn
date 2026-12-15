import { describe, expect, it } from "vitest";
import {
  getLegacyRedirectPath,
  rerouteLegacyEndpoint,
  resolveTrackerRegion
} from "./legacy-routes";

const redirect = (path: string, preferred?: string): string | null => {
  const url = new URL(path, "https://tools.example");
  return getLegacyRedirectPath(url.pathname, url.searchParams, () => preferred);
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
