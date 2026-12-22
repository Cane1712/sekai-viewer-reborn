import { describe, expect, it } from "vitest";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { UNKNOWN_REGION_PATHNAME } from "#content/lib/region-routes.js";
import { legacyRedirectLocation, rerouteUnderBase, resolveLegacyPath } from "./routing";

const targetFor = (path: string, region: SupportedRegion = "jp", basePath = "/classic") => {
  const url = new URL(path, "https://viewer.example");
  return legacyRedirectLocation(url.pathname, url.search, () => region, basePath);
};

const locationFor = (
  path: string,
  region: SupportedRegion = "jp",
  basePath = "/classic"
): string | null => targetFor(path, region, basePath)?.location ?? null;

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

  it("routes the old tracker endpoints to today's, keeping the base", () => {
    expect(rerouteUnderBase("/classic/eventtracker/jp/graph", "/classic")).toBe(
      "/classic/tracker/jp/graph"
    );
    expect(rerouteUnderBase("/eventtracker/en/time", "")).toBe("/tracker/en/time");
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
    "/user",
    "/user/login",
    "/user/forgot/callback?code=secret",
    "/connect/discord/redirect?access_token=secret",
    "/announcement",
    "/announcement/12",
    "/translation",
    "/translation/announcement-1"
  ])("sends the ended page %s home, without its query and uncached", (path) => {
    expect(targetFor(path, "jp", "")).toEqual({ location: "/", personal: true });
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

describe("legacyRedirectLocation: tool and media addresses", () => {
  it.each([
    ["/eventtracker?region=en", "/classic/tracker/en"],
    ["/eventtracker?id=150", "/classic/tracker/jp?eventId=150"],
    ["/music_recommend", "/classic/music-recommender"],
    ["/l2d", "/classic/live2d"],
    ["/l2d/v2_01ichika", "/classic/live2d/v2_01ichika"],
    ["/storyreader/eventStory/12/1?region=tw", "/classic/story-reader/tw/event/12-1?region=tw"],
    ["/storyreader-live2d/cardStory/1/2/3", "/classic/live2d/story-reader/jp/card/3"]
  ])("sends %s to this site's page %s", (path, location) => {
    expect(locationFor(path)).toBe(location);
  });

  it("uses the visitor's region where the address names none", () => {
    expect(locationFor("/eventtracker", "kr")).toBe("/classic/tracker/kr");
    expect(locationFor("/storyreader/eventStory/12/1", "en")).toBe(
      "/classic/story-reader/en/event/12-1"
    );
  });

  it("marks only answers that depend on the visitor's region as theirs", () => {
    expect(targetFor("/eventtracker")?.personal).toBe(true);
    expect(targetFor("/storyreader/eventStory/12/1")?.personal).toBe(true);
    expect(targetFor("/storyreader/eventStory/12/1?region=tw")?.personal).toBe(false);
    expect(targetFor("/l2d")?.personal).toBe(false);
  });

  it("works without a base path", () => {
    expect(locationFor("/l2d", "jp", "")).toBe("/live2d");
    expect(locationFor("/music_recommend", "jp", "")).toBe("/music-recommender");
  });

  it("recognizes percent-encoded segments", () => {
    expect(locationFor("/%73toryreader/eventStory/12/1")).toBe(
      "/classic/story-reader/jp/event/12-1"
    );
    expect(locationFor("/%65venttracker/%65n")).toBe("/classic/tracker/en");
  });

  it.each([
    "/event_calc",
    "/eventanalyzer",
    "/tracker/jp",
    "/music-recommender",
    "/chibi",
    "/live2d",
    "/story-reader",
    "/storyreader",
    "/storyreader/eventStory",
    "/storyreader-live2d"
  ])("leaves today's page %s alone", (path) => {
    expect(locationFor(path)).toBeNull();
  });

  it("leaves an address with a segment that does not decode alone", () => {
    expect(locationFor("/storyreader/%")).toBeNull();
    expect(locationFor("/eventtracker/%E3%83")).toBeNull();
  });
});

describe("old list-only addresses", () => {
  it("are not redirected when they name an id", () => {
    expect(locationFor("/stamp/12")).toBeNull();
    expect(locationFor("/comic/3")).toBeNull();
  });
});
