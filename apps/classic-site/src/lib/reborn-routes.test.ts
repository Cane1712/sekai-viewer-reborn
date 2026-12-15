import { describe, expect, it } from "vitest";
import { rebornPageRoutes } from "./reborn-routes";

describe("rebornPageRoutes", () => {
  it("lists the content app's pages as route ids", () => {
    expect(rebornPageRoutes.content).toEqual(
      expect.arrayContaining(["/", "/cards/[region]", "/news/[region]", "/support"])
    );
  });

  it("lists the tools app's pages", () => {
    expect([...rebornPageRoutes.tools].sort()).toEqual([
      "/",
      "/music-recommender",
      "/tracker/[region]"
    ]);
  });

  it("lists the media lab app's pages, readers included", () => {
    expect(rebornPageRoutes.mediaLab).toEqual(
      expect.arrayContaining([
        "/chibi/[modelName]",
        "/live2d/[modelId]",
        "/live2d/story-reader/[region]/[storyType]/[storyId]",
        "/story-reader/[storyType]"
      ])
    );
  });

  it("names only pages, never route groups, layouts or file names", () => {
    const all = Object.values(rebornPageRoutes).flat();
    expect(all.every((route) => route.startsWith("/"))).toBe(true);
    expect(all.some((route) => /\+|\(.*\)|\.svelte/.test(route))).toBe(false);
  });
});
