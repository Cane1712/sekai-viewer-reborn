import { describe, expect, it } from "vitest";
import {
  getSpoilerQueryTarget,
  isSpoilerQueryRoute,
  readSpoilerQuery,
  withSpoilerQuery
} from "./spoiler-query";

describe("spoiler query", () => {
  it("covers the pages whose loads read the spoiler query", () => {
    for (const routeId of [
      "/",
      "/character/[region]/[id]",
      "/costume/[region]/[id]",
      "/costumes/[region]",
      "/music/[region]/[id]",
      "/stamps/[region]",
      "/unit/[region]/[unit]",
      "/virtual-live/[region]/[id]"
    ]) {
      expect(isSpoilerQueryRoute(routeId)).toBe(true);
    }
    // These lists sync ?spoiler themselves.
    expect(isSpoilerQueryRoute("/musics/[region]")).toBe(false);
    expect(isSpoilerQueryRoute("/cards/[region]")).toBe(false);
    // The API ignores spoiler for sound tracks, so their list keeps one URL.
    expect(isSpoilerQueryRoute("/mysekai/soundtracks/[region]")).toBe(false);
    expect(isSpoilerQueryRoute(null)).toBe(false);
    expect(isSpoilerQueryRoute(undefined)).toBe(false);
  });

  it("reads only an explicit true", () => {
    expect(readSpoilerQuery(new URLSearchParams("spoiler=true"))).toBe(true);
    expect(readSpoilerQuery(new URLSearchParams("spoiler=false"))).toBe(false);
    expect(readSpoilerQuery(new URLSearchParams("spoiler=1"))).toBe(false);
    expect(readSpoilerQuery(new URLSearchParams())).toBe(false);
  });

  it("writes spoiler=true when on and removes the parameter when off", () => {
    const url = new URL("https://example.test/music/jp/1?tab=info#vocals");
    expect(withSpoilerQuery(url, true).href).toBe(
      "https://example.test/music/jp/1?tab=info&spoiler=true#vocals"
    );
    expect(
      withSpoilerQuery(new URL("https://example.test/music/jp/1?spoiler=true"), false).href
    ).toBe("https://example.test/music/jp/1");
    // The input URL is not modified.
    expect(url.href).toBe("https://example.test/music/jp/1?tab=info#vocals");
  });

  describe("getSpoilerQueryTarget", () => {
    const route = "/music/[region]/[id]";
    const target = (search: string, spoiler: boolean, routeId: string | null = route) =>
      getSpoilerQueryTarget(new URL(`https://example.test/music/jp/1${search}`), routeId, spoiler)
        ?.href ?? null;

    it.each([
      ["", false],
      ["?spoiler=true", true],
      ["?tab=info&spoiler=true", true]
    ] as const)("keeps %j when spoiler is %s", (search, spoiler) => {
      expect(target(search, spoiler)).toBe(null);
    });

    it.each([
      ["", true, "https://example.test/music/jp/1?spoiler=true"],
      ["?spoiler=1", true, "https://example.test/music/jp/1?spoiler=true"],
      ["?spoiler=true&spoiler=true", true, "https://example.test/music/jp/1?spoiler=true"],
      ["?spoiler=true", false, "https://example.test/music/jp/1"],
      ["?spoiler=false", false, "https://example.test/music/jp/1"],
      ["?spoiler=", false, "https://example.test/music/jp/1"]
    ] as const)("moves %j to the canonical URL when spoiler is %s", (search, spoiler, href) => {
      expect(target(search, spoiler)).toBe(href);
    });

    it("leaves pages that do not read the parameter alone", () => {
      expect(target("", true, "/musics/[region]")).toBe(null);
      expect(target("?spoiler=1", false, null)).toBe(null);
    });
  });
});
