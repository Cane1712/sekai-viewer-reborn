import { describe, expect, it } from "vitest";
import { buildClassicNav, classicNavLabelKeys } from "./nav";
import { buildPagination } from "./pagination";
import {
  buildCollapsedSectionsCookie,
  buildDrawerOpenCookie,
  parseCollapsedSections,
  readClassicShellState,
  readDocumentShellState
} from "./shell-state";

const nav = (path: string, baseUrl = "") =>
  buildClassicNav({
    t: (key) => key,
    region: "tw",
    baseUrl,
    currentUrl: new URL(path, "https://viewer.test")
  });

const flatten = (sections: ReturnType<typeof nav>) =>
  sections.flatMap((section) => section.items.flatMap((item) => [item, ...(item.children ?? [])]));

/** The id of the active entry that links somewhere (a child rather than its group). */
const activeLeaf = (sections: ReturnType<typeof nav>) =>
  flatten(sections).find((item) => item.active && !item.children)?.id ?? null;

describe("buildClassicNav", () => {
  it("links the tracker of the first tracked region for a region the tracker lacks", () => {
    const trackerOf = (region: string) =>
      flatten(
        buildClassicNav({
          t: (key) => key,
          region,
          baseUrl: "",
          currentUrl: new URL("/", "https://viewer.test")
        })
      ).find((item) => item.id === "eventTracker")?.href;
    expect(trackerOf("cn")).toBe("/tracker/jp");
    expect(trackerOf(" KR ")).toBe("/tracker/kr");
  });

  it("keeps classic's sections and item order", () => {
    const sections = nav("/");
    expect(sections.map((section) => section.id)).toEqual([
      "community",
      "information",
      "tools",
      "about"
    ]);
    expect(sections[1]?.items.map((item) => item.id)).toEqual([
      "card",
      "music",
      "gacha",
      "event",
      "stamp",
      "comic",
      "character",
      "mysekaiFixture",
      "mission",
      "honor",
      "live2d",
      "chibi",
      "costume",
      "virtualLive"
    ]);
  });

  it("builds regional links to this site's pages", () => {
    const items = new Map(flatten(nav("/")).map((item) => [item.id, item]));
    expect(items.get("card")?.href).toBe("/cards/tw");
    expect(items.get("mission.normal")?.href).toBe("/missions/tw?family=normalMissions");
    expect(items.get("honor.bonds")?.href).toBe("/honors/tw?honor_type=bonds");
    expect(items.get("eventTracker")?.href).toBe("/tracker/tw");
    expect(items.get("musicRecommend")?.href).toBe("/music-recommender");
    expect(items.get("live2d")?.href).toBe("/live2d");
    expect(items.get("storyReader.live2d")?.href).toBe("/storyreader-live2d");
    expect(items.get("mission.livepass")?.disabled).toBe(true);
    expect(items.get("costume")?.href).toBe("/costumes/tw");
    expect(items.get("gameNews")?.href).toBe("/news/tw");
    expect(items.get("mission.story")?.href).toBe("/missions/tw?family=storyMissions");
    expect(items.get("mission.livepass")?.href).toBeUndefined();
    expect(items.get("mission.all")?.href).toBe("/missions/tw?family=all");
    expect(items.get("updates")?.href).toBe("/updates");
  });

  it("ends the About section with the update log", () => {
    expect(nav("/")[3]?.items.map((item) => item.id)).toEqual([
      "settings",
      "support",
      "about",
      "updates"
    ]);
    expect(activeLeaf(nav("/updates"))).toBe("updates");
    expect(activeLeaf(nav("/missions/tw?family=all"))).toBe("mission.all");
  });

  it("marks the active item and its parent", () => {
    const sections = nav("/missions/tw?family=normalMissions");
    const items = new Map(flatten(sections).map((item) => [item.id, item]));
    expect(items.get("mission.normal")?.active).toBe(true);
    expect(items.get("mission.character")?.active).toBe(false);
    expect(items.get("mission")?.active).toBe(true);
    expect(items.get("home")?.active).toBe(false);
    expect(activeLeaf(sections)).toBe("mission.normal");

    expect(activeLeaf(nav("/card/tw/12"))).toBe("card");
    expect(activeLeaf(nav("/honors/tw"))).toBe("honor.others");
    expect(activeLeaf(nav("/eventtracker"))).toBe("eventTracker");
    expect(activeLeaf(nav("/tracker/jp"))).toBe("eventTracker");
    expect(activeLeaf(nav("/music-recommender"))).toBe("musicRecommend");
    expect(activeLeaf(nav("/chibi/x"))).toBe("chibi");
  });

  it("puts the base path before every link", () => {
    const items = new Map(flatten(nav("/", "/classic")).map((item) => [item.id, item]));
    expect(items.get("home")?.href).toBe("/classic/");
    expect(items.get("card")?.href).toBe("/classic/cards/tw");
    expect(items.get("live2d")?.href).toBe("/classic/live2d");
    expect(items.get("storyReader.text")?.href).toBe("/classic/storyreader");
    expect(items.get("eventTracker")?.href).toBe("/classic/tracker/tw");
  });

  it("marks the story reader entries on their selectors and readers", () => {
    expect(activeLeaf(nav("/live2d/abc"))).toBe("live2d");
    expect(activeLeaf(nav("/l2d"))).toBe("live2d");
    expect(activeLeaf(nav("/storyreader/eventStory/12"))).toBe("storyReader.text");
    expect(activeLeaf(nav("/story-reader/event"))).toBe("storyReader.text");
    expect(activeLeaf(nav("/storyreader-live2d/unitStory"))).toBe("storyReader.live2d");
    const player = nav("/live2d/story-reader/jp/event/1-1");
    const items = new Map(flatten(player).map((item) => [item.id, item]));
    expect(activeLeaf(player)).toBe("storyReader.live2d");
    expect(items.get("storyReader")?.active).toBe(true);
    expect(items.get("live2d")?.active).toBe(false);
    expect(items.get("storyReader.text")?.active).toBe(false);
  });

  it("does not mark an item for a path that only shares its first letters", () => {
    expect(activeLeaf(nav("/updates-old"))).toBeNull();
    expect(activeLeaf(nav("/storyreader-live2d"))).toBe("storyReader.live2d");
    expect(activeLeaf(nav("/storyreader/jp/1"))).toBe("storyReader.text");
  });

  it("labels every item with a shared nav key", () => {
    const keys = new Set(classicNavLabelKeys);
    for (const item of flatten(nav("/"))) expect(keys.has(item.label)).toBe(true);
  });
});

describe("shell state cookies", () => {
  it("reads the shared cookies, falling back to a legacy rail cookie", () => {
    const read = (values: Record<string, string>) =>
      readClassicShellState({ get: (name) => values[name] }, "legacy_rail");
    expect(read({})).toEqual({ drawerOpen: true, collapsedSections: [] });
    expect(read({ legacy_rail: "1" }).drawerOpen).toBe(false);
    expect(read({ legacy_rail: "1", sekai_drawer_open: "1" }).drawerOpen).toBe(true);
    expect(read({ sekai_nav_collapsed: "tools,bogus,about" }).collapsedSections).toEqual([
      "tools",
      "about"
    ]);
  });

  it("reads what it writes, for both drawer states and every set of collapsed sections", () => {
    const sectionIds = ["community", "information", "tools", "about"] as const;
    const subsets = Array.from({ length: 2 ** sectionIds.length }, (_, mask) =>
      sectionIds.filter((_, index) => mask & (1 << index))
    );
    for (const drawerOpen of [true, false]) {
      for (const collapsedSections of subsets) {
        document.cookie = buildDrawerOpenCookie(drawerOpen);
        document.cookie = buildCollapsedSectionsCookie(collapsedSections);
        expect(readDocumentShellState()).toEqual({ drawerOpen, collapsedSections });
      }
    }
    document.cookie = "sekai_drawer_open=; Max-Age=0; Path=/";
    document.cookie = "sekai_nav_collapsed=; Max-Age=0; Path=/";
  });

  it("writes path-wide cookies", () => {
    expect(buildDrawerOpenCookie(false)).toMatch(/^sekai_drawer_open=0; Path=\/;/);
    expect(buildCollapsedSectionsCookie(["tools", "about"])).toContain(
      "sekai_nav_collapsed=tools%2Cabout"
    );
    expect(parseCollapsedSections(undefined)).toEqual([]);
  });
});

describe("buildPagination", () => {
  const pages = (count: number, page: number) =>
    buildPagination({ count, page }).map((item) =>
      item.type === "page"
        ? item.page
        : item.type === "previous" || item.type === "next"
          ? item.type[0]
          : "…"
    );

  it("matches MUI's item list", () => {
    expect(pages(10, 1)).toEqual(["p", 1, 2, 3, 4, 5, "…", 10, "n"]);
    expect(pages(10, 5)).toEqual(["p", 1, "…", 4, 5, 6, "…", 10, "n"]);
    expect(pages(10, 10)).toEqual(["p", 1, "…", 6, 7, 8, 9, 10, "n"]);
    expect(pages(3, 2)).toEqual(["p", 1, 2, 3, "n"]);
  });

  it("disables the arrows at the ends", () => {
    const items = buildPagination({ count: 3, page: 1, showFirstButton: true });
    expect(items[0]).toEqual({ type: "first", page: 1, disabled: true });
    expect(items.at(-1)).toEqual({ type: "next", page: 2, disabled: false });
  });
});
