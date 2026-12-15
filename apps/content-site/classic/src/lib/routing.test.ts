import { describe, expect, it } from "vitest";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { UNKNOWN_REGION_PATHNAME } from "#lib/region-routes.js";
import {
  legacyRedirectLocation,
  rerouteUnderBase,
  resolveLegacyPath,
  type SiteBaseUrls
} from "./routing";

const sites = { tools: "https://tools.example/classic", mediaLab: "https://lab.example/classic/" };

const locationFor = (
  path: string,
  region: SupportedRegion = "jp",
  basePath = "/classic",
  siteUrls: SiteBaseUrls = sites
): string | null => {
  const url = new URL(path, "https://viewer.example");
  return legacyRedirectLocation(url.pathname, url.search, () => region, siteUrls, basePath);
};

describe("rerouteUnderBase", () => {
  it("routes an unknown region nowhere, keeping the base", () => {
    expect(rerouteUnderBase("/classic/cards/xx", "/classic")).toBe(
      `/classic${UNKNOWN_REGION_PATHNAME}`
    );
  });

  it("leaves a supported region and other routes alone", () => {
    expect(rerouteUnderBase("/classic/cards/jp", "/classic")).toBeUndefined();
    expect(rerouteUnderBase("/classic/updates", "/classic")).toBeUndefined();
  });
});

describe("legacyRedirectLocation: content addresses", () => {
  it.each([
    ["/card", "/classic/cards/jp"],
    ["/card/", "/classic/cards/jp"],
    ["/card/1", "/classic/card/jp/1"],
    ["/music", "/classic/musics/jp"],
    ["/music/12", "/classic/music/jp/12"],
    ["/gacha", "/classic/gachas/jp"],
    ["/gacha/3", "/classic/gacha/jp/3"],
    ["/event", "/classic/events/jp"],
    ["/event/150", "/classic/event/jp/150"],
    ["/stamp", "/classic/stamps/jp"],
    ["/comic", "/classic/comics/jp"],
    ["/chara", "/classic/characters/jp"],
    ["/chara/21", "/classic/character/jp/21"],
    ["/unit/light_sound", "/classic/unit/jp/light_sound"],
    ["/unit/piapro", "/classic/unit/jp/piapro"],
    ["/mysekai/fixture", "/classic/mysekai/fixtures/jp"],
    ["/mysekai/fixture/7", "/classic/mysekai/fixture/jp/7"],
    ["/mission/title", "/classic/missions/jp?family=honorMissions"],
    ["/mission/normal", "/classic/missions/jp?family=normalMissions"],
    ["/mission/beginner", "/classic/missions/jp?family=beginnerMissions"],
    ["/mission/character", "/classic/missions/jp?family=characterMissionV2s"],
    ["/honor/bonds", "/classic/honors/jp?honor_type=bonds"],
    ["/honor/others", "/classic/honors/jp"],
    ["/virtual_live", "/classic/virtual-lives/jp"],
    ["/virtual_live/5", "/classic/virtual-live/jp/5"]
  ])("sends %s to %s", (path, location) => {
    expect(locationFor(path)).toBe(location);
  });

  it("uses the visitor's region", () => {
    expect(locationFor("/card/1", "tw")).toBe("/classic/card/tw/1");
    expect(locationFor("/music", "en")).toBe("/classic/musics/en");
  });

  it("keeps the query, the target's own query winning", () => {
    expect(locationFor("/card?page=2")).toBe("/classic/cards/jp?page=2");
    expect(locationFor("/mission/normal?family=other&x=1")).toBe(
      "/classic/missions/jp?family=normalMissions&x=1"
    );
  });

  it("works without a base path", () => {
    expect(locationFor("/card/1", "jp", "")).toBe("/card/jp/1");
  });

  it.each([
    "/card/jp",
    "/card/jp/1",
    "/card/01",
    "/card/0",
    "/card/abc",
    "/card/1/2",
    "/music/en/12",
    "/chara/jp",
    "/unit/jp",
    "/unit/jp/idol",
    "/mysekai/fixture/jp",
    "/mysekai/fixture/jp/7",
    "/mission",
    "/mission/livepass",
    "/honor",
    "/honor/jp",
    "/cards",
    "/",
    "/support",
    "/about"
  ])("leaves %s alone", (path) => {
    expect(locationFor(path)).toBeNull();
  });

  it.each([
    ["/card/%31", "/classic/card/jp/1"],
    ["/%63ard/12", "/classic/card/jp/12"],
    ["/%6Dysekai/fixture/%37", "/classic/mysekai/fixture/jp/7"],
    ["/unit/light%5Fsound", "/classic/unit/jp/light_sound"],
    ["/mission/%6Eormal", "/classic/missions/jp?family=normalMissions"]
  ])("reads the percent-encoded %s like its plain spelling: %s", (path, location) => {
    expect(locationFor(path)).toBe(location);
  });

  it.each(["/card/%", "/card/%E3%83", "/%/1", "/card/1%2F2", "/card/a%2Fb", "/mysekai%2Ffixture"])(
    "leaves %s alone: a segment that does not decode or holds a slash",
    (path) => {
      expect(locationFor(path)).toBeNull();
    }
  );

  it("does not ask for the region of a path that is not an old address", () => {
    let asked = false;
    resolveLegacyPath("/support", "", () => {
      asked = true;
      return "jp";
    });
    expect(asked).toBe(false);
  });
});

describe("legacyRedirectLocation: tool and lab addresses", () => {
  it.each([
    ["/eventtracker?region=en", "https://tools.example/classic/eventtracker?region=en"],
    ["/music_recommend", "https://tools.example/classic/music_recommend"],
    ["/event_calc", "https://tools.example/classic/event_calc"],
    ["/eventanalyzer", "https://tools.example/classic/eventanalyzer"],
    ["/tracker/jp?eventId=12", "https://tools.example/classic/tracker/jp?eventId=12"],
    ["/music-recommender", "https://tools.example/classic/music-recommender"],
    ["/l2d", "https://lab.example/classic/l2d"],
    ["/l2d/v2_01ichika", "https://lab.example/classic/l2d/v2_01ichika"],
    [
      "/storyreader/eventStory/12/1?region=tw",
      "https://lab.example/classic/storyreader/eventStory/12/1?region=tw"
    ],
    [
      "/storyreader-live2d/cardStory/1/2/3",
      "https://lab.example/classic/storyreader-live2d/cardStory/1/2/3"
    ],
    ["/chibi", "https://lab.example/classic/chibi"],
    ["/story-reader", "https://lab.example/classic/story-reader"],
    ["/live2d", "https://lab.example/classic/live2d"]
  ])("sends %s to the other site: %s", (path, location) => {
    expect(locationFor(path)).toBe(location);
  });

  it("recognizes a percent-encoded first segment, passing the path on as written", () => {
    expect(locationFor("/%73toryreader/eventStory/12/1")).toBe(
      "https://lab.example/classic/%73toryreader/eventStory/12/1"
    );
    expect(locationFor("/%65venttracker/%65n")).toBe(
      "https://tools.example/classic/%65venttracker/%65n"
    );
  });

  it("leaves an address with a segment that does not decode alone", () => {
    expect(locationFor("/storyreader/%")).toBeNull();
    expect(locationFor("/eventtracker/%E3%83")).toBeNull();
  });

  it("leaves them alone when the site is not configured", () => {
    expect(locationFor("/l2d", "jp", "/classic", { tools: "", mediaLab: " " })).toBeNull();
    expect(
      locationFor("/eventtracker", "jp", "/classic", { tools: null, mediaLab: null })
    ).toBeNull();
  });
});
