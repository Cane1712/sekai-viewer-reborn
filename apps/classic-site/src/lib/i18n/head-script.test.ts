// The page query script sends a visitor to the URL of their saved region and spoiler setting
// before first paint, with the answer of `getPageQueryTarget` that the layout reconciles with.
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  // A query with markup checks the configuration cannot close the inline script.
  PUBLIC_REBORN_SITE_BASE_URL: "https://reborn.test/?a=</script>"
}));

import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { getPageQueryTarget } from "#content/lib/region-query.js";
import {
  createClassicHeadScriptConfig,
  createClassicHeadScriptTransform,
  createClassicPageQueryScript,
  createClassicPageQueryScriptConfig
} from "./head-script";

type Visit = {
  href: string;
  cookie?: string;
  storage?: Record<string, string>;
  referrer?: string;
};

const ORIGIN = "https://classic.test";
const BASE = "/classic";

const runPageQueryScript = (pathname: string, visit: Visit) => {
  const html = createClassicPageQueryScript(pathname);
  const code = html.replace(/^<script>\n?/, "").replace(/\n?<\/script>\n?$/, "");
  const storage = new Map(Object.entries(visit.storage ?? {}));
  const location = {
    href: visit.href,
    origin: new URL(visit.href).origin,
    replaced: null as string | null,
    replace(href: string) {
      this.replaced = href;
    }
  };
  const root = { style: { visibility: "" } };
  runInNewContext(code, {
    document: { cookie: visit.cookie ?? "", referrer: visit.referrer ?? "", documentElement: root },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value)
    },
    location,
    URL,
    setTimeout: () => 0,
    addEventListener: () => undefined
  });
  return { replaced: location.replaced, hidden: root.style.visibility === "hidden", storage };
};

const display = (showSpoilerContent: boolean) => ({
  content_site_content_display_settings: JSON.stringify({ showSpoilerContent })
});

describe("the page query script", () => {
  const pages: [string, string][] = [
    ["/", "/"],
    ["/music/jp/1", "/music/[region]/[id]"],
    ["/cards/jp", "/cards/[region]"]
  ];
  const queries = ["", "?region=en", "?region=xx", "?spoiler=true", "?x=1&spoiler=1&region=jp"];
  const saved: [SupportedRegion, boolean][] = [
    ["jp", false],
    ["en", true],
    ["kr", false]
  ];
  const cases = pages.flatMap(([pathname, routeId]) =>
    queries.flatMap((query) =>
      saved.map(([region, spoiler]) => [pathname, routeId, query, region, spoiler] as const)
    )
  );

  it.each(cases)(
    "goes where getPageQueryTarget goes (%s%s, saved %s, spoiler %s)",
    (pathname, routeId, query, region, spoiler) => {
      const href = `${ORIGIN}${BASE}${pathname === "/" ? "" : pathname}${query}#top`;
      const result = runPageQueryScript(pathname, {
        href,
        cookie: `sekai_preferred_region=${region}`,
        storage: display(spoiler)
      });
      const expected = getPageQueryTarget(new URL(href), routeId, { region, spoiler });
      expect(result.replaced).toBe(expected?.href ?? null);
      expect(result.hidden).toBe(expected !== null);
    }
  );

  it("reads the region from storage when no cookie names one", () => {
    const result = runPageQueryScript("/", {
      href: `${ORIGIN}${BASE}`,
      storage: { "home-region": "tw" }
    });
    expect(result.replaced).toBe(`${ORIGIN}${BASE}?region=tw`);
  });

  it("is left out of pages whose URL carries no setting", () => {
    expect(createClassicPageQueryScript("/cards/jp")).toBe("");
    expect(createClassicPageQueryScriptConfig("/").regionQuery).toBe(true);
    expect(createClassicPageQueryScriptConfig("/stamps/jp").spoilerQuery).toBe(true);
  });

  it("keeps its configuration inside the script element", () => {
    const html = createClassicPageQueryScript("/");
    expect(html.indexOf("</script>")).toBe(html.lastIndexOf("</script>"));
  });

  it("runs before the language script", () => {
    const html = createClassicHeadScriptTransform("/")({
      html: "<head><!-- %sekai.i18n.head-script% --></head>"
    });
    expect(html.indexOf("contentDisplayStorageKey")).toBeLessThan(html.indexOf("pendingAttribute"));
  });

  describe("arriving from Reborn on another origin", () => {
    const href = `${ORIGIN}${BASE}/music/jp/1?spoiler=true`;

    it("keeps spoiler=true and saves it", () => {
      const result = runPageQueryScript("/music/jp/1", {
        href,
        referrer: "https://reborn.test/",
        storage: display(false)
      });
      expect(result.replaced).toBeNull();
      expect(
        JSON.parse(result.storage.get("content_site_content_display_settings")!)
      ).toMatchObject({ showSpoilerContent: true });
    });

    it("saves spoilers off when Reborn's URL carries none", () => {
      const result = runPageQueryScript("/music/jp/1", {
        href: `${ORIGIN}${BASE}/music/jp/1`,
        referrer: "https://reborn.test/music/jp/1",
        storage: display(true)
      });
      expect(result.replaced).toBeNull();
      expect(
        JSON.parse(result.storage.get("content_site_content_display_settings")!)
      ).toMatchObject({ showSpoilerContent: false });
    });

    it("follows the saved setting for a visit from anywhere else", () => {
      const result = runPageQueryScript("/music/jp/1", {
        href,
        referrer: "https://elsewhere.test/",
        storage: display(false)
      });
      expect(result.replaced).toBe(`${ORIGIN}${BASE}/music/jp/1`);
    });
  });
});

describe("the language script's configuration", () => {
  it("fetches a content page's own Reborn dictionaries only", () => {
    const { files } = createClassicHeadScriptConfig("/card/jp/4");
    expect(files).toEqual(expect.arrayContaining(["card"]));
    expect(files.some((file) => file.includes("-site/"))).toBe(false);
  });

  it("adds the tools app's dictionaries on a tools page", () => {
    const { files } = createClassicHeadScriptConfig("/tracker/jp");
    expect(files).toEqual(expect.arrayContaining(["tools-site/tracker"]));
    expect(files.some((file) => file.startsWith("media-lab-site/"))).toBe(false);
  });

  it("adds the media lab app's dictionaries on a media lab page, once each", () => {
    const { files } = createClassicHeadScriptConfig("/live2d");
    expect(files).toEqual(expect.arrayContaining(["media-lab-site/live2d"]));
    expect(new Set(files).size).toBe(files.length);
  });
});

describe("the head script transform", () => {
  const placeholder = "<!-- %sekai.i18n.head-script% -->";

  it("leaves a chunk without the placeholder alone", () => {
    const transform = createClassicHeadScriptTransform("/");
    expect(transform({ html: "<body></body>" })).toBe("<body></body>");
  });

  it("fills the placeholder of the first chunk that has it, and only that one", () => {
    const transform = createClassicHeadScriptTransform("/");
    const first = transform({ html: `<head>${placeholder}</head>` });
    expect(first).not.toContain(placeholder);
    expect(first).toContain("pendingAttribute");
    expect(transform({ html: placeholder })).toBe(placeholder);
  });
});
