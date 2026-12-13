import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyPageCache,
  EDGE_CACHE_CONTROL,
  failedLoadFallback,
  failedWhenEmpty,
  getEdgeCacheHeaders,
  getPageCacheHeaders,
  holdForPageCache,
  isDegradedLoadValue,
  isNotFoundRender,
  NO_STORE_CONTROL,
  getFirstScreenBudgetMs,
  isPageCacheEligible,
  PAGE_CACHE_HOLD_MS,
  pageCacheTiers,
  redirectOnlyPageRoutes,
  skipPageCache,
  withResponseHeaders,
  type PageCacheEvent
} from "./page-cache";

const privateEnv = vi.hoisted(() => ({ PAGE_CACHE: "true" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PAGE_CACHE() {
    return privateEnv.PAGE_CACHE;
  }
}));

beforeEach(() => {
  privateEnv.PAGE_CACHE = "true";
});

const routesDirectory = resolve(process.cwd(), "src/routes");

/** Every route id under `src/routes` that renders a page. */
const pageRouteIds = (): string[] =>
  [
    ...new Set(
      readdirSync(routesDirectory, { recursive: true, encoding: "utf8" })
        .filter((file) => /(?:^|[/\\])\+page(?:\.server)?\.(?:svelte|ts)$/.test(file))
        .map((file) => {
          const directory = dirname(file);
          return directory === "." ? "/" : `/${directory.split(sep).join("/")}`;
        })
    )
  ].sort();

describe("page cache tiers", () => {
  it("classifies every page route, so a new page cannot go uncached unnoticed", () => {
    const routeIds = pageRouteIds();
    expect(routeIds).toContain("/");
    expect(routeIds).toContain("/card/[region]/[id]");
    expect([...Object.keys(pageCacheTiers), ...redirectOnlyPageRoutes].sort()).toEqual(routeIds);
    expect(
      redirectOnlyPageRoutes.filter((routeId) => Object.hasOwn(pageCacheTiers, routeId))
    ).toEqual([]);
  });

  it("lists only routes that always redirect as redirect-only", () => {
    expect(redirectOnlyPageRoutes).toEqual(["/events/[region]/list"]);
    for (const routeId of redirectOnlyPageRoutes) {
      const source = readFileSync(`${routesDirectory}${routeId}/+page.server.ts`, "utf8");
      expect(source, routeId).toMatch(/redirect\(/);
    }
  });

  it("applies the not-found rule on every page of a single item", () => {
    // `isNotFoundRender` directly, or `loadMysekaiDetail`'s `notFound` status, which
    // `isDegradedLoadValue` reads.
    const detailRoutes = pageRouteIds().filter((routeId) => /\[(?:id|unit)\]$/.test(routeId));
    expect(detailRoutes.length).toBeGreaterThan(8);
    for (const routeId of detailRoutes) {
      const source = readFileSync(`${routesDirectory}${routeId}/+page.server.ts`, "utf8");
      expect(source, routeId).toMatch(/isNotFoundRender\(|loadMysekaiDetail\(/);
    }
  });

  it("keeps current events, gachas, shows and news on the short live tier", () => {
    const live = Object.entries(pageCacheTiers)
      .filter(([, tier]) => tier === "live")
      .map(([routeId]) => routeId)
      .sort();
    expect(live).toEqual([
      "/",
      "/event/[region]/[id]",
      "/events/[region]",
      "/gacha/[region]/[id]",
      "/gachas/[region]",
      "/news/[region]",
      "/virtual-live/[region]/[id]",
      "/virtual-lives/[region]"
    ]);
  });

  it("sends the agreed header values", () => {
    expect(EDGE_CACHE_CONTROL).toEqual({
      live: "max-age=60, stale-while-revalidate=3600",
      catalogue: "max-age=300, stale-while-revalidate=604800",
      notices: "max-age=60, stale-while-revalidate=300"
    });
    expect(getEdgeCacheHeaders("live")).toEqual({
      "cache-control": "public, max-age=0",
      "cloudflare-cdn-cache-control": "max-age=60, stale-while-revalidate=3600"
    });
    expect(NO_STORE_CONTROL).toBe("private, no-store");
    // `s-maxage` would turn Cloudflare's stale-while-revalidate off.
    for (const value of Object.values(EDGE_CACHE_CONTROL)) expect(value).not.toContain("s-maxage");
  });
});

const pageEvent = ({
  method = "GET",
  routeId = "/cards/[region]" as string | null,
  userAgent,
  isDataRequest = false,
  locals = {} as App.Locals
}: {
  method?: string;
  routeId?: string | null;
  userAgent?: string;
  isDataRequest?: boolean;
  locals?: App.Locals;
} = {}): PageCacheEvent => ({
  request: new Request("https://example.test/cards/jp", {
    method,
    headers: userAgent ? { "user-agent": userAgent } : {}
  }),
  route: { id: routeId },
  locals,
  isDataRequest
});

const html = (init: ResponseInit = {}) =>
  new Response([204, 304].includes(init.status ?? 200) ? null : "<html>", {
    ...init,
    headers: { "content-type": "text/html; charset=utf-8", ...init.headers }
  });

const json = (init: ResponseInit = {}) =>
  new Response("{}", { ...init, headers: { "content-type": "application/json", ...init.headers } });

const noStore = { "cache-control": "private, no-store" };

describe("getPageCacheHeaders", () => {
  it.each([
    ["/", "live"],
    ["/event/[region]/[id]", "live"],
    ["/cards/[region]", "catalogue"],
    ["/updates", "catalogue"]
  ] as const)("gives %s the %s edge headers", (routeId, tier) => {
    expect(getPageCacheHeaders(pageEvent({ routeId }), html())).toEqual(getEdgeCacheHeaders(tier));
  });

  it("caches a HEAD request like the page", () => {
    expect(getPageCacheHeaders(pageEvent({ method: "HEAD" }), html())).toEqual(
      getEdgeCacheHeaders("catalogue")
    );
  });

  it("leaves SvelteKit's own header on `__data.json` alone", () => {
    // SvelteKit sends every data response as `private, no-store`; a 200 data response can still
    // carry an error or a redirect node, so it is never made cacheable.
    const data = json({ headers: { "cache-control": "private, no-store" } });
    expect(getPageCacheHeaders(pageEvent({ isDataRequest: true }), data)).toBeNull();
    expect(data.headers.get("cache-control")).toBe("private, no-store");
  });

  it.each([
    ["a POST", pageEvent({ method: "POST" }), html()],
    ["its own cache-control", pageEvent(), html({ headers: { "cache-control": "no-cache" } })],
    [
      "an endpoint's own cache-control",
      pageEvent({ routeId: "/event/[region]/[id]/rewards" }),
      json({ headers: { "cache-control": "private, max-age=300" } })
    ]
  ])("leaves a response with %s alone", (_name, event, response) => {
    expect(getPageCacheHeaders(event, response)).toBeNull();
  });

  it.each([
    ["a 404", pageEvent(), html({ status: 404 })],
    ["a 500 error page", pageEvent(), html({ status: 500 })],
    [
      "a 308 redirect",
      pageEvent(),
      new Response(null, { status: 308, headers: { location: "/" } })
    ],
    ["a 204", pageEvent(), html({ status: 204 })],
    ["a 304", pageEvent(), html({ status: 304 })],
    ["a cookie", pageEvent(), html({ headers: { "set-cookie": "a=1; Path=/" } })],
    ["an endpoint without a header", pageEvent({ routeId: "/healthz" }), json()],
    ["a data request without a header", pageEvent({ isDataRequest: true }), json()],
    ["JSON on a page route", pageEvent(), json()],
    ["an unclassified page", pageEvent({ routeId: "/new-page" }), html()],
    ["a prototype key", pageEvent({ routeId: "constructor" }), html()],
    ["no route", pageEvent({ routeId: null }), html({ status: 404 })],
    ["no content type", pageEvent(), new Response("<html>")],
    ["a HEAD 404", pageEvent({ method: "HEAD" }), html({ status: 404 })]
  ])("keeps a response with %s out of every cache", (_name, event, response) => {
    expect(getPageCacheHeaders(event, response)).toEqual(noStore);
  });

  it("keeps a page that a load marked as degraded out of the cache", () => {
    expect(getPageCacheHeaders(pageEvent({ locals: { pageCache: "skip" } }), html())).toEqual(
      noStore
    );
  });

  it.each([
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Twitterbot/1.0",
    "facebookexternalhit/1.1"
  ])("keeps the link-preview render for %s out of the cache", (userAgent) => {
    expect(getPageCacheHeaders(pageEvent({ userAgent }), html())).toEqual(noStore);
  });
});

describe("applyPageCache", () => {
  it("sets the edge headers when the switch is on", () => {
    const response = html();
    expect(applyPageCache(pageEvent(), response)).toBe(response);
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE_CACHE_CONTROL.catalogue);
    expect(response.headers.has("vary")).toBe(false);
  });

  it("fails closed on a response it does not make cacheable", () => {
    const response = html({ status: 500 });
    expect(applyPageCache(pageEvent(), response)).toBe(response);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });

  it("copies a redirect with immutable headers to mark it", () => {
    const original = Response.redirect("https://example.test/new", 308);
    const response = applyPageCache(pageEvent(), original);
    expect(response).not.toBe(original);
    expect(response.status).toBe(308);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it.each(["", "false"])("changes nothing when the switch is %j", (value) => {
    privateEnv.PAGE_CACHE = value;
    for (const response of [html(), html({ status: 404 }), json()]) {
      expect(applyPageCache(pageEvent({ userAgent: "Discordbot" }), response)).toBe(response);
      expect(response.headers.has("cache-control")).toBe(false);
      expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
    }
  });
});

describe("withResponseHeaders", () => {
  it("copies a response with immutable headers without buffering its body", async () => {
    const original = Response.redirect("https://example.test/new", 301);
    const response = withResponseHeaders(original, { "x-test": "1", "x-other": "2" });

    expect(response).not.toBe(original);
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://example.test/new");
    expect(response.headers.get("x-test")).toBe("1");
    expect(response.headers.get("x-other")).toBe("2");
  });
});

describe("failed loads", () => {
  it("returns the fallback and marks the page", () => {
    const locals: App.Locals = { pageCacheEligible: true };
    const fallback = { items: [] };
    expect(failedLoadFallback(locals, fallback)).toBe(fallback);
    expect(locals.pageCache).toBe("skip");
  });

  it("marks only an empty list", () => {
    const locals: App.Locals = { pageCacheEligible: true };
    const items = [{ unit: "light_sound" }];
    expect(failedWhenEmpty(locals)(items)).toBe(items);
    expect(locals.pageCache).toBeUndefined();
    const empty: never[] = [];
    expect(failedWhenEmpty(locals)(empty)).toBe(empty);
    expect(locals.pageCache).toBe("skip");
  });

  it("marks nothing on a request the edge does not cache", () => {
    const locals: App.Locals = { pageCacheEligible: false };
    failedLoadFallback(locals, []);
    skipPageCache(locals);
    expect(locals.pageCache).toBeUndefined();
  });
});

describe("isDegradedLoadValue", () => {
  it.each([
    [null, true],
    [undefined, true],
    [{ page: {}, loadFailed: true }, true],
    [{ card: null, error: "failedToLoadCardData" }, true],
    [{ status: "error" }, true],
    [{ status: "error", item: null }, true],
    [{ status: "notFound", item: null }, true],
    [{ page: {}, loadFailed: false }, false],
    [{ card: {}, error: null }, false],
    [{ status: "ready", items: [] }, false],
    [{ status: "unavailable" }, false],
    [[], false],
    ["text", false],
    [0, false]
  ])("treats %j as degraded: %s", (value, degraded) => {
    expect(isDegradedLoadValue(value)).toBe(degraded);
  });
});

describe("isNotFoundRender", () => {
  it.each([
    [{ card: null, error: null }, "card", true],
    [{ unit: null, members: [], loadFailed: false }, "unit", true],
    [{ status: "notFound", item: null }, "item", true],
    [{ card: null, error: "failedToLoadCardData" }, "card", true],
    [null, "card", true],
    [{ card: { id: 1 }, error: null }, "card", false],
    [{ status: "ready", item: { id: 1 } }, "item", false],
    [{ music: {}, error: null }, "music", false]
  ])("reads %j (item %s) as not found: %s", (payload, key, notFound) => {
    expect(isNotFoundRender(payload, key)).toBe(notFound);
  });
});

describe("holdForPageCache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("leaves a page cacheable when its data resolved within the budget", async () => {
    const locals: App.Locals = { pageCacheEligible: true };
    await holdForPageCache(locals, [Promise.resolve({ loadFailed: false }), "plain"]);
    expect(locals.pageCache).toBeUndefined();
  });

  it("marks a page whose data shows a failure", async () => {
    const locals: App.Locals = { pageCacheEligible: true };
    await holdForPageCache(locals, [Promise.resolve({ loadFailed: false }), Promise.resolve(null)]);
    expect(locals.pageCache).toBe("skip");
  });

  it("marks a page whose data rejected", async () => {
    const locals: App.Locals = { pageCacheEligible: true };
    await holdForPageCache(locals, [Promise.reject(new Error("down"))]);
    expect(locals.pageCache).toBe("skip");
  });

  it("applies a load's own degraded check to the results", async () => {
    const locals: App.Locals = { pageCacheEligible: true };
    const isDegraded = vi.fn(([music]: [{ music: null }]) => music.music === null);
    await holdForPageCache(locals, [Promise.resolve({ music: null })], isDegraded);
    expect(isDegraded).toHaveBeenCalledWith([{ music: null }]);
    expect(locals.pageCache).toBe("skip");
  });

  it("marks a page whose data is still streaming when the budget runs out", async () => {
    vi.useFakeTimers();
    const locals: App.Locals = { pageCacheEligible: true };
    const held = holdForPageCache(locals, [new Promise(() => {})]);
    await vi.advanceTimersByTimeAsync(PAGE_CACHE_HOLD_MS - 1);
    expect(locals.pageCache).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await held;
    expect(locals.pageCache).toBe("skip");
  });

  it("honours a shorter budget", async () => {
    vi.useFakeTimers();
    const locals: App.Locals = { pageCacheEligible: true };
    const held = holdForPageCache(locals, [new Promise(() => {})], undefined, 500);
    await vi.advanceTimersByTimeAsync(500);
    await held;
    expect(locals.pageCache).toBe("skip");
  });

  it.each([{}, { pageCacheEligible: false }])(
    "waits for nothing on a request the edge does not cache (%j)",
    async (requestLocals) => {
      const locals: App.Locals = { ...requestLocals };
      const rejected = Promise.reject(new Error("down"));
      rejected.catch(() => {});
      await holdForPageCache(locals, [new Promise(() => {}), rejected]);
      expect(locals.pageCache).toBeUndefined();
    }
  );
});

describe("isPageCacheEligible", () => {
  const request = (method = "GET", userAgent?: string) =>
    new Request("https://example.test/", {
      method,
      headers: userAgent ? { "user-agent": userAgent } : {}
    });

  it.each([
    ["a GET document", request(), false, "true", true],
    ["a HEAD document", request("HEAD"), false, "true", true],
    ["a data request", request(), true, "true", false],
    ["a crawler", request("GET", "Mozilla/5.0 (compatible; Discordbot/2.0)"), false, "true", false],
    ["a POST", request("POST"), false, "true", false],
    ["a GET with the switch off", request(), false, "", false],
    ["a GET with the switch false", request(), false, "false", false]
  ])("holds %s: %s", (_name, req, isDataRequest, pageCache, eligible) => {
    privateEnv.PAGE_CACHE = pageCache;
    expect(isPageCacheEligible({ request: req, isDataRequest })).toBe(eligible);
  });
});

describe("getFirstScreenBudgetMs", () => {
  it("extends a first-screen budget to the hold on a request the edge may cache only", () => {
    expect(PAGE_CACHE_HOLD_MS).toBe(3000);
    expect(getFirstScreenBudgetMs({ pageCacheEligible: true }, 500)).toBe(PAGE_CACHE_HOLD_MS);
    expect(getFirstScreenBudgetMs({ pageCacheEligible: false }, 500)).toBe(500);
    expect(getFirstScreenBudgetMs({}, 800)).toBe(800);
  });
});
