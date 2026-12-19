import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  readRegionQuery,
  readSpoilerQuery,
  readsRegionQuery,
  readsSpoilerQuery,
  regionQueryRoutes,
  spoilerQueryRoutes,
  viewPath,
  viewTarget,
  type ViewSettings
} from "./view-query.js";

const JP: ViewSettings = { region: "jp", spoiler: false };
const TW: ViewSettings = { region: "tw", spoiler: false };
const TW_SPOILERS: ViewSettings = { region: "tw", spoiler: true };

const target = (href: string, settings: ViewSettings): string | null =>
  viewTarget(new URL(href, "https://neo.test"), settings)?.href.replace("https://neo.test", "") ??
  null;

describe("view query", () => {
  it("matches routes by their parameters", () => {
    expect(readsRegionQuery("/")).toBe(true);
    expect(readsRegionQuery("/model/v2_21miku_school")).toBe(true);
    expect(readsRegionQuery("/library/more")).toBe(true);
    expect(readsRegionQuery("/card/jp/1")).toBe(false);
    expect(readsRegionQuery("/libraryx")).toBe(false);
    expect(readsRegionQuery("/library/")).toBe(true);
    expect(readsRegionQuery("/model/")).toBe(false);
    expect(readsRegionQuery("/model/a/b")).toBe(false);
    expect(readsSpoilerQuery("/unit/tw/piapro")).toBe(true);
    expect(readsSpoilerQuery("/api/schedule/en")).toBe(true);
    expect(readsSpoilerQuery("/me")).toBe(false);
  });

  it("reads exactly one valid value", () => {
    expect(readRegionQuery(new URLSearchParams("region=tw"))).toBe("tw");
    expect(readRegionQuery(new URLSearchParams("region=xx"))).toBe("jp");
    expect(readRegionQuery(new URLSearchParams("region=tw&region=en"))).toBe("jp");
    expect(readSpoilerQuery(new URLSearchParams("spoiler=1"))).toBe(true);
    expect(readSpoilerQuery(new URLSearchParams("spoiler=true"))).toBe(false);
  });

  it("leaves the defaults out of the URL", () => {
    expect(target("/", JP)).toBeNull();
    expect(target("/library?tab=cards", JP)).toBeNull();
    expect(target("/library?spoiler=1", JP)).toBe("/library");
    expect(target("/?region=xx", JP)).toBe("/");
  });

  it("writes the saved server and spoilers where a route reads them", () => {
    expect(target("/", TW)).toBe("/?region=tw");
    expect(target("/library?tab=cards", TW_SPOILERS)).toBe(
      "/library?tab=cards&region=tw&spoiler=1"
    );
    expect(target("/me", TW_SPOILERS)).toBe("/me?region=tw");
    expect(target("/unit/jp/piapro", TW_SPOILERS)).toBe("/unit/jp/piapro?spoiler=1");
    expect(target("/card/jp/1", TW_SPOILERS)).toBeNull();
  });

  it("keeps a valid server a link names until the visitor picks another", () => {
    expect(viewTarget(new URL("https://neo.test/?region=tw"), JP, true)?.href).toBe(
      "https://neo.test/"
    );
    expect(viewTarget(new URL("https://neo.test/?region=tw"), TW, true)).toBeNull();
    expect(target("/?region=en", TW)).toBeNull();
    expect(target("/?region=en", JP)).toBeNull();
    expect(target("/library?region=kr&spoiler=1", TW)).toBe("/library?region=kr");
  });

  it("keeps the path, query and hash of a link", () => {
    expect(viewPath("/library?tab=songs#top", "https://neo.test/", TW)).toBe(
      "/library?tab=songs&region=tw#top"
    );
    expect(viewPath("/card/jp/1?trained=1", "https://neo.test/", TW)).toBe("/card/jp/1?trained=1");
  });
});

describe("the inline script in app.html", () => {
  const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  const script = /<script id="neo-view-query">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

  const run = (href: string, cookie: string): string | null => {
    let replaced: string | null = null;
    runInNewContext(script, {
      URL,
      RegExp,
      document: { cookie },
      location: {
        href: new URL(href, "https://neo.test").href,
        replace: (next: string) => (replaced = next)
      }
    });
    return replaced === null ? null : (replaced as string).replace("https://neo.test", "");
  };

  it("lists the same routes as view-query.ts", () => {
    const list = (name: string) =>
      JSON.parse(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);`).exec(script)?.[1] ?? "null");
    expect(list("REGION_ROUTES")).toEqual([...regionQueryRoutes]);
    expect(list("SPOILER_ROUTES")).toEqual([...spoilerQueryRoutes]);
  });

  it.each([
    ["/", ""],
    ["/", "sekai_preferred_region=tw"],
    ["/", "sekai_preferred_region=jp; neo_unreleased=on"],
    ["/?region=en", "sekai_preferred_region=tw"],
    ["/?region=zz", "sekai_preferred_region=kr"],
    ["/library?tab=cards", "sekai_preferred_region=cn; neo_unreleased=on"],
    ["/library?spoiler=1", ""],
    ["/me", "neo_unreleased=on; sekai_preferred_region=en"],
    ["/unit/jp/piapro", "neo_unreleased=on"],
    ["/card/jp/1", "neo_unreleased=on; sekai_preferred_region=tw"],
    ["/model/v2_21miku", "sekai_preferred_region=xx"]
  ])("sends %s with cookies %j where viewTarget does", (href, cookie) => {
    const region = /sekai_preferred_region=(\w+)/.exec(cookie)?.[1];
    const settings: ViewSettings = {
      region:
        region === "en" || region === "tw" || region === "kr" || region === "cn" ? region : "jp",
      spoiler: cookie.includes("neo_unreleased=on")
    };
    expect(run(href, cookie)).toBe(target(href, settings));
  });
});
