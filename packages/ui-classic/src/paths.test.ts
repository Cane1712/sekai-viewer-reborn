import { describe, expect, it } from "vitest";
import {
  buildRebornHref,
  crossSiteHref,
  matchesPageRoute,
  stripBase,
  toRebornPageRoutes,
  toRebornRouteId,
  withBase
} from "./paths";

const routes = toRebornPageRoutes([
  "../../../src/routes/+page.svelte",
  "../../../src/routes/cards/[region]/+page.svelte",
  "../../../src/routes/card/[region]/[id]/+page.svelte",
  "../../../src/routes/(group)/support/+page.svelte",
  "../../../src/routes/docs/[[lang]]/[...rest]/+page.svelte"
]);

describe("base path helpers", () => {
  it("strips the base path, and only a whole leading segment", () => {
    expect(stripBase("/classic/card/jp/4", "/classic")).toBe("/card/jp/4");
    expect(stripBase("/classic", "/classic")).toBe("/");
    expect(stripBase("/classic/", "/classic")).toBe("/");
    expect(stripBase("/classical/x", "/classic")).toBe("/classical/x");
    expect(stripBase("/card/jp/4", "")).toBe("/card/jp/4");
  });

  it("adds the base path, with the trailing slash SvelteKit gives the root", () => {
    expect(withBase("/cards/jp", "/classic")).toBe("/classic/cards/jp");
    expect(withBase("/", "/classic")).toBe("/classic/");
    expect(withBase("/cards/jp", "")).toBe("/cards/jp");
  });

  it("gives back the same path after adding and removing a base", () => {
    const bases = ["", "/classic", "/viewer/classic", "/c"];
    const paths = [
      "/",
      "/cards/jp",
      "/card/jp/4/",
      "/classic",
      "/classic/card/jp/4",
      "/viewer/classic/x",
      "/c",
      "/%63ards/jp"
    ];
    for (const basePath of bases) {
      for (const path of paths) {
        expect(stripBase(withBase(path, basePath), basePath), `${basePath} ${path}`).toBe(path);
      }
    }
  });

  it("maps classic route ids to Reborn's", () => {
    expect(toRebornRouteId("/(classic)")).toBe("/");
    expect(toRebornRouteId("/(classic)/card/[region]/[id]")).toBe("/card/[region]/[id]");
    expect(toRebornRouteId(null)).toBeNull();
  });
});

describe("Reborn page routes", () => {
  it("reads route ids from glob keys, dropping groups", () => {
    expect(routes).toEqual([
      "/",
      "/cards/[region]",
      "/card/[region]/[id]",
      "/support",
      "/docs/[[lang]]/[...rest]"
    ]);
  });

  it("matches pathnames against parameters, optional and rest segments", () => {
    expect(matchesPageRoute("/", routes)).toBe(true);
    expect(matchesPageRoute("/card/jp/4", routes)).toBe(true);
    expect(matchesPageRoute("/card/jp", routes)).toBe(false);
    expect(matchesPageRoute("/settings", routes)).toBe(false);
    expect(matchesPageRoute("/docs/a/b/c", routes)).toBe(true);
    expect(matchesPageRoute("/docs", routes)).toBe(true);
  });

  it("matches an optional parameter followed by a literal, with or without it", () => {
    const docs = ["/docs/[[lang]]/end"];
    expect(matchesPageRoute("/docs/end", docs)).toBe(true);
    expect(matchesPageRoute("/docs/en/end", docs)).toBe(true);
    expect(matchesPageRoute("/docs/en/wrong", docs)).toBe(false);
    expect(matchesPageRoute("/docs/en/end/extra", docs)).toBe(false);
  });

  it("compares segments decoded, and matches nothing with a segment that does not decode", () => {
    expect(matchesPageRoute("/%63ards/jp", routes)).toBe(true);
    expect(matchesPageRoute("/card/jp/%34", routes)).toBe(true);
    expect(matchesPageRoute("/card/jp/%E0%A4%A", routes)).toBe(false);
    expect(matchesPageRoute("/docs/en/%E0%A4%A", routes)).toBe(false);
  });
});

describe("the Classic | Reborn switch", () => {
  const location = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });

  it("hides without a Reborn URL", () => {
    expect(buildRebornHref(undefined, location("/classic/"), routes, "/classic")).toBeNull();
    expect(buildRebornHref("  ", location("/classic/"), routes, "/classic")).toBeNull();
  });

  it("keeps path, query and hash on the Reborn host", () => {
    expect(
      buildRebornHref(
        "https://reborn.example/",
        location("/classic/card/jp/4", "?trained=1", "#skill"),
        routes,
        "/classic"
      )
    ).toBe("https://reborn.example/card/jp/4?trained=1#skill");
  });

  it("keeps an encoded path as it is while matching it decoded", () => {
    expect(
      buildRebornHref(
        "https://reborn.example",
        location("/classic/%63ards/jp", "?q=a%20b", "#top"),
        routes,
        "/classic"
      )
    ).toBe("https://reborn.example/%63ards/jp?q=a%20b#top");
  });

  it("works for a Reborn served from the root of the same host", () => {
    expect(buildRebornHref("/", location("/classic/cards/jp", "?page=2"), routes, "/classic")).toBe(
      "/cards/jp?page=2"
    );
  });

  it("stays on the Reborn origin when the path has repeated slashes", () => {
    const page = location("/classic//cards/jp", "?q=1", "#art");
    const fromRoot = buildRebornHref("/", page, routes, "/classic");
    expect(fromRoot).toBe("/cards/jp?q=1#art");
    expect(new URL(fromRoot!, "https://viewer.test/classic//cards/jp").origin).toBe(
      "https://viewer.test"
    );
    expect(buildRebornHref("https://reborn.example/", page, routes, "/classic")).toBe(
      "https://reborn.example/cards/jp?q=1#art"
    );
    expect(buildRebornHref("/", location("///card//jp/4"), routes, "")).toBe("/card/jp/4");
  });

  it("sends a classic-only page to Reborn's home, also when its address is encoded", () => {
    const readerRoutes = ["/story-reader/[region]/[storyType]/[storyId]"];
    const classicOnly = ["/story-reader/[region]/mysekai-talk/[...rest]"];
    const reborn = (pathname: string) =>
      buildRebornHref(
        "https://reborn.example",
        location(pathname),
        readerRoutes,
        "/classic",
        classicOnly
      );
    expect(reborn("/classic/story-reader/jp/mysekai-talk/12")).toBe("https://reborn.example/");
    expect(reborn("/classic/story-reader/jp/%6Dysekai-talk/12")).toBe("https://reborn.example/");
    expect(reborn("/classic/story-reader/jp/event-story/12")).toBe(
      "https://reborn.example/story-reader/jp/event-story/12"
    );
  });

  it("falls back to Reborn's home for a page Reborn does not have", () => {
    expect(
      buildRebornHref("https://reborn.example", location("/classic/settings"), routes, "/classic")
    ).toBe("https://reborn.example/");
  });

  it("works for a classic build on its own host", () => {
    expect(buildRebornHref("https://reborn.example", location("/card/jp/4"), routes, "")).toBe(
      "https://reborn.example/card/jp/4"
    );
  });
});

describe("cross-site links", () => {
  it("joins a base URL and a path, and stays root-relative without one", () => {
    expect(crossSiteHref("https://tools.example/", "/eventtracker")).toBe(
      "https://tools.example/eventtracker"
    );
    expect(crossSiteHref("", "eventtracker")).toBe("/eventtracker");
    expect(crossSiteHref(undefined, "/eventtracker")).toBe("/eventtracker");
  });
});
