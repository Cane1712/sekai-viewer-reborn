import { describe, expect, it } from "vitest";
import { buildClassicNav } from "@platform/ui-classic";
import { addToolsHome } from "./tools-nav";

// The drawer as the layout builds it.
const navAt = (pathname: string, region = "jp") =>
  addToolsHome(
    buildClassicNav({
      t: (key) => key,
      region,
      contentBaseUrl: "https://content.example",
      toolsBaseUrl: "/classic",
      mediaLabBaseUrl: "",
      currentUrl: { pathname, searchParams: new URLSearchParams() },
      currentApp: "tools"
    }),
    { pathname, toolsBase: "/classic", label: "Tools" }
  );

const item = (nav: ReturnType<typeof navAt>, id: string) =>
  nav.flatMap((section) => section.items).find((entry) => entry.id === id);

describe("the tools drawer", () => {
  it("links the tracker and the recommender to their pages and marks them there", () => {
    const tracker = navAt("/tracker/en", "en");
    expect(item(tracker, "eventTracker")).toMatchObject({
      href: "/classic/tracker/en",
      active: true
    });
    expect(item(tracker, "musicRecommend")).toMatchObject({
      href: "/classic/music-recommender",
      active: false
    });
    expect(item(navAt("/music-recommender"), "musicRecommend")?.active).toBe(true);
    // CN has no tracker.
    expect(item(navAt("/", "cn"), "eventTracker")?.href).toBe("/classic/tracker/jp");
  });

  it("puts the tools home first in the Tools section, marked only on the home page", () => {
    const tools = navAt("/").find((section) => section.id === "tools");
    expect(tools?.items[0]).toMatchObject({ id: "toolsHome", href: "/classic/", active: true });
    expect(item(navAt("/event_calc"), "toolsHome")?.active).toBe(false);
    expect(
      navAt("/")
        .filter((section) => section.id !== "tools")
        .flatMap((section) => section.items)
        .some((entry) => entry.id === "toolsHome")
    ).toBe(false);
  });

  it("keeps the classic-only tools and the other sites' links", () => {
    const nav = navAt("/event_calc");
    expect(item(nav, "eventCalc")).toMatchObject({ href: "/classic/event_calc", active: true });
    expect(item(nav, "card")?.href).toBe("https://content.example/cards/jp");
  });
});
