import { describe, expect, it } from "vitest";
import { base, buildRebornHref, stripBase, withBase } from "./paths";

// The test build's base is `/classic` (see `vitest.config.ts`); the generic cases are in the kit.
describe("path helpers bound to this build's base", () => {
  it("default to the build's base path", () => {
    expect(base).toBe("/classic");
    expect(stripBase("/classic/card/jp/4")).toBe("/card/jp/4");
    expect(withBase("/cards/jp")).toBe("/classic/cards/jp");
  });

  it("build the Reborn address from a pathname under the build's base", () => {
    expect(
      buildRebornHref(
        "https://reborn.example",
        { pathname: "/classic/card/jp/4", search: "?trained=1", hash: "" },
        ["/card/[region]/[id]"]
      )
    ).toBe("https://reborn.example/card/jp/4?trained=1");
  });
});

describe("the Classic | Reborn switch on a MySekai talk", () => {
  const readerRoutes = ["/story-reader/[region]/[storyType]/[storyId]"];
  const reborn = (pathname: string) =>
    buildRebornHref(
      "https://reborn.example",
      { pathname, search: "?x=1", hash: "" },
      readerRoutes,
      "/classic"
    );

  it("goes to Reborn's home, where the reader has no such story type", () => {
    expect(reborn("/classic/story-reader/jp/mysekai-talk/12")).toBe("https://reborn.example/");
    expect(reborn("/classic/story-reader/jp/%6Dysekai-talk/12")).toBe("https://reborn.example/");
  });

  it("keeps the address of every other story", () => {
    expect(reborn("/classic/story-reader/jp/event-story/12")).toBe(
      "https://reborn.example/story-reader/jp/event-story/12?x=1"
    );
  });
});
