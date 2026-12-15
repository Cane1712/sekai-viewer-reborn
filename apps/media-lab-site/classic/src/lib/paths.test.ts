import { describe, expect, it } from "vitest";
import { base, buildRebornHref, stripBase, withBase } from "./paths";

describe("this build's base path", () => {
  it("is the default base of stripBase and withBase", () => {
    expect(base).toBe("/classic");
    expect(stripBase("/classic/live2d")).toBe("/live2d");
    expect(withBase("/live2d")).toBe("/classic/live2d");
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
