import { describe, expect, it } from "vitest";
import { getRegionChangeTarget, getSavedRegionTarget } from "./region-query";

const at = (path: string) => {
  const url = new URL(path, "https://tools.example");
  return { pathname: url.pathname, searchParams: url.searchParams, hash: url.hash };
};

describe("getSavedRegionTarget", () => {
  it("moves the event calculator without a region to the saved tracker region", () => {
    expect(getSavedRegionTarget(at("/event_calc"), "en")).toBe("/event_calc?region=en");
    expect(getSavedRegionTarget(at("/event_calc/?deckPower=1#r"), "kr")).toBe(
      "/event_calc/?deckPower=1&region=kr#r"
    );
  });

  it("leaves the recommender without a region on JP, as Reborn reads it", () => {
    expect(getSavedRegionTarget(at("/music-recommender?deckPower=1#r"), "en")).toBeNull();
  });

  it("keeps a region in the URL, the default region and other pages", () => {
    expect(getSavedRegionTarget(at("/event_calc?region=jp"), "en")).toBeNull();
    expect(getSavedRegionTarget(at("/event_calc"), "jp")).toBeNull();
    // CN has no tracker data: JP, which needs no query.
    expect(getSavedRegionTarget(at("/event_calc"), "cn")).toBeNull();
    expect(getSavedRegionTarget(at("/tracker/jp"), "en")).toBeNull();
    expect(getSavedRegionTarget(at("/"), "en")).toBeNull();
  });
});

describe("getRegionChangeTarget", () => {
  it("moves the tracker to the new region's current event", () => {
    expect(getRegionChangeTarget(at("/tracker/jp?eventId=3"), "tw")).toBe("/tracker/tw");
    expect(getRegionChangeTarget(at("/tracker/en"), "cn")).toBe("/tracker/jp");
  });

  it("changes `?region=` on a query page and leaves other pages", () => {
    expect(getRegionChangeTarget(at("/event_calc?region=jp&x=1"), "en")).toBe(
      "/event_calc?region=en&x=1"
    );
    expect(getRegionChangeTarget(at("/eventanalyzer"), "en")).toBeNull();
    expect(getRegionChangeTarget(at("/"), "en")).toBeNull();
  });
});
