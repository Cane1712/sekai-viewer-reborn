import { buildClassicNav, type ClassicNavItem } from "@platform/ui-classic";
import { describe, expect, it } from "vitest";
import { withMediaLabPages } from "./media-lab-nav";

const navFor = (pathname: string) =>
  withMediaLabPages(
    buildClassicNav({
      t: (key) => key,
      region: "jp",
      contentBaseUrl: "https://content.test",
      toolsBaseUrl: "https://tools.test",
      mediaLabBaseUrl: "/classic",
      currentUrl: { pathname, searchParams: new URLSearchParams() },
      currentApp: "mediaLab"
    }),
    pathname,
    "/classic"
  );

const flatten = (items: readonly ClassicNavItem[]): ClassicNavItem[] =>
  items.flatMap((item) => [item, ...flatten(item.children ?? [])]);

const item = (pathname: string, id: string): ClassicNavItem | undefined =>
  flatten(navFor(pathname).flatMap((section) => section.items)).find((entry) => entry.id === id);

describe("withMediaLabPages", () => {
  it("links the media lab items to this build's pages", () => {
    expect(item("/", "live2d")?.href).toBe("/classic/live2d");
    expect(item("/", "chibi")?.href).toBe("/classic/chibi");
    expect(item("/", "storyReader.text")?.href).toBe("/classic/storyreader");
    expect(item("/", "storyReader.live2d")?.href).toBe("/classic/storyreader-live2d");
    expect(item("/", "live2d")?.crossApp).toBe(false);
  });

  it("marks the item of the current page, and its group", () => {
    expect(item("/live2d/abc", "live2d")?.active).toBe(true);
    expect(item("/chibi/x", "chibi")?.active).toBe(true);
    expect(item("/story-reader/event", "storyReader.text")?.active).toBe(true);
    expect(item("/story-reader/event", "storyReader")?.active).toBe(true);
    const player = "/live2d/story-reader/jp/event/1-1";
    expect(item(player, "storyReader.live2d")?.active).toBe(true);
    expect(item(player, "live2d")?.active).toBe(false);
    expect(item(player, "storyReader.text")?.active).toBe(false);
    expect(item("/storyreader/eventStory/12", "storyReader.text")?.active).toBe(true);
    expect(item("/storyreader-live2d/unitStory", "storyReader.live2d")?.active).toBe(true);
    expect(item("/storyreader-live2d/unitStory", "storyReader.text")?.active).toBe(false);
  });

  it("leaves the other sites' items as built", () => {
    expect(item("/", "card")?.href).toMatch(/^https:\/\/content\.test\//);
  });
});
