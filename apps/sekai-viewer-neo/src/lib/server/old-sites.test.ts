import type { MasterApi } from "@platform/sekai-domain";
import { MasterApiError } from "@platform/sekai-domain";
import { isRedirect } from "@sveltejs/kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRequest } from "#lib/test/app-server.js";
import {
  currentEventHref,
  oldModelHref,
  oldStoryHref,
  oldStoryListHref,
  oldTrackerHref
} from "./old-sites.js";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 22);
const event = (id: number, start: number, end: number) => ({
  id,
  name: `event ${id}`,
  startAt: start,
  aggregateAt: end,
  closedAt: end + DAY
});

const apiOf = (answers: Record<string, unknown>): MasterApi =>
  ({
    get: vi.fn(async (path: string) => {
      if (!(path in answers)) throw new MasterApiError(path, 503);
      return answers[path];
    })
  }) as unknown as MasterApi;

const units = {
  "unitStories/jp/list": {
    items: [
      { unit: "idol", chapters: [{ id: 21, chapterNo: 1 }] },
      { unit: "light_sound", chapters: [{ id: 11, chapterNo: 1 }] }
    ]
  }
};

beforeEach(() => resetRequest());

describe("old tracker and recommender addresses", () => {
  it("lead to the ranking of the event they name", () => {
    expect(oldTrackerHref("en", "150")).toBe("/event/en/150?tab=rank");
    expect(oldTrackerHref("en", "0")).toBeNull();
    expect(oldTrackerHref("en", null)).toBeNull();
  });

  it("lead to the running event, else the latest, else Now", async () => {
    const running = [event(3, now + DAY, now + 9 * DAY), event(2, now - DAY, now + DAY)];
    const ended = [event(1, now - 9 * DAY, now - 5 * DAY)];
    const href = (items: unknown[]) =>
      currentEventHref(apiOf({ "events/jp/list": { items } }), "jp", "pick", now);
    expect(await href(running)).toBe("/event/jp/2?tab=pick");
    expect(await href(ended)).toBe("/event/jp/1?tab=pick");
    expect(await href([])).toBe("/?region=jp");
    expect(await currentEventHref(apiOf({}), "tw", "rank", now)).toBe("/?region=tw");
  });
});

describe("old Media Lab addresses", () => {
  it("lead models to their character's viewer", () => {
    expect(oldModelHref("live2d", "21miku_collabo01_t2")).toBe(
      "/model/character-21?kind=live2d&costume=21miku_collabo01_t2"
    );
    expect(oldModelHref("chibi", "sd_01ichika_normal")).toBe(
      "/model/character-1?kind=chibi&costume=sd_01ichika_normal"
    );
    expect(oldModelHref("live2d", "normal_miku_v3")).toBe("/characters");
  });

  it("lead story lists to where Neo lists them", () => {
    expect(oldStoryListHref()).toBe("/characters?tab=story");
    expect(oldStoryListHref("event")).toBe("/library?cat=events");
    expect(oldStoryListHref("card")).toBe("/library?cat=cards");
  });

  it.each([
    ["event", "150-3", "/story/jp/event/150-3"],
    ["event", "150", "/library?cat=events"],
    ["event", "150-3-1", "/library?cat=events"],
    ["card", "42", "/story/jp/card/42"],
    ["card", "x", "/library?cat=cards"],
    ["character", "5", "/story/jp/character/5"],
    ["profile", "99", "/characters?tab=story"],
    ["unit", "light_sound-1-4", "/story/jp/unit/11-4"],
    ["unit", "light_sound-9-4", "/characters?tab=story"],
    ["unit", "light_sound", "/characters?tab=story"],
    ["area-talk", "1838", "/characters?tab=story"]
  ])("lead the %s story %s to %s", async (storyType, storyId, href) => {
    expect(await oldStoryHref(apiOf(units), { region: "jp", storyType, storyId })).toBe(href);
  });

  it("lead a story of an unknown server, or one that cannot be looked up, to a list", async () => {
    const story = { storyType: "unit", storyId: "idol-1-1" };
    expect(await oldStoryHref(apiOf(units), { region: "xx", ...story })).toBe(
      "/characters?tab=story"
    );
    expect(await oldStoryHref(apiOf({}), { region: "jp", ...story })).toBe("/characters?tab=story");
  });
});

describe("the old sites' routes", () => {
  const pages = import.meta.glob<{ load: (event: unknown) => unknown }>([
    "/src/routes/{chibi,live2d,music-recommender,story-reader,tracker}/**/+page.server.ts"
  ]);
  const visit = async (route: string, params: Record<string, string> = {}, search = "") => {
    const page = await pages[`/src/routes${route}/+page.server.ts`]();
    const fetch = vi.fn(async () => Response.json({}, { status: 503 }));
    try {
      await page.load({ params, fetch, url: new URL(`https://neo.test/${search}`) });
    } catch (thrown) {
      if (isRedirect(thrown)) return `${thrown.status} ${thrown.location}`;
      throw thrown;
    }
    return "no redirect";
  };
  const story = { region: "jp", storyType: "event", storyId: "1-2" };

  it.each([
    ["/chibi", {}, "", "308 /characters"],
    [
      "/chibi/[modelName]",
      { modelName: "sd_20mizuki_unit" },
      "",
      "308 /model/character-20?kind=chibi&costume=sd_20mizuki_unit"
    ],
    ["/live2d", {}, "", "308 /characters"],
    [
      "/live2d/[modelId]",
      { modelId: "v2_20mizuki_unit" },
      "",
      "308 /model/character-20?kind=live2d&costume=v2_20mizuki_unit"
    ],
    ["/live2d/story-reader/[region]/[storyType]/[storyId]", story, "", "307 /story/jp/event/1-2"],
    ["/story-reader/[region]/[storyType]/[storyId]", story, "", "307 /story/jp/event/1-2"],
    ["/story-reader", {}, "", "308 /characters?tab=story"],
    ["/story-reader/[storyType]", { storyType: "card" }, "", "308 /library?cat=cards"],
    ["/tracker/[[region]]", { region: "en" }, "?eventId=9", "308 /event/en/9?tab=rank"],
    ["/tracker/[[region]]", {}, "", "307 /?region=jp"],
    ["/music-recommender", {}, "?region=kr", "307 /?region=kr"]
  ])("%s redirects (%o%s)", async (route, params, search, expected) => {
    expect(await visit(route, params, search)).toBe(expected);
  });
});
