import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyDataCache,
  applyPageCache,
  DATA_CACHE_MAX_BYTES,
  EDGE_CACHE_CONTROL,
  endpointCachePolicies,
  getEndpointCacheHeaders,
  getImageCacheHeaders,
  getPartialImageCacheHeaders,
  IMAGE_BROWSER_CACHE_CONTROL,
  IMAGE_EDGE_CACHE_CONTROL,
  IMAGE_PARTIAL_BROWSER_CACHE_CONTROL,
  IMAGE_PARTIAL_EDGE_CACHE_CONTROL,
  isCompleteDataPayload,
  jsonForEdge,
  failedLoadFallback,
  failedWhenEmpty,
  getEdgeCacheHeaders,
  getPageCacheHeaders,
  holdForPageCache,
  isDegradedLoadValue,
  isNotFoundRender,
  NO_STORE_CONTROL,
  PAGE_CACHE_TAG,
  getFirstScreenBudgetMs,
  isPageCacheEligible,
  PAGE_CACHE_HOLD_MS,
  pageCacheTiers,
  redirectOnlyPageRoutes,
  skipPageCache,
  withResponseHeaders,
  type EndpointCacheEvent,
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

/** Every route id under `src/routes` with a file whose name matches `pattern`. */
const routeIdsWith = (pattern: RegExp): string[] =>
  [
    ...new Set(
      readdirSync(routesDirectory, { recursive: true, encoding: "utf8" })
        .filter((file) => pattern.test(file))
        .map((file) => {
          const directory = dirname(file);
          return directory === "." ? "/" : `/${directory.split(sep).join("/")}`;
        })
    )
  ].sort();

/** Every route id under `src/routes` that renders a page. */
const pageRouteIds = (): string[] => routeIdsWith(/(?:^|[/\\])\+page(?:\.server)?\.(?:svelte|ts)$/);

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
      "cloudflare-cdn-cache-control": "max-age=60, stale-while-revalidate=3600",
      "cache-tag": "site-pages"
    });
    expect(PAGE_CACHE_TAG).toBe("site-pages");
    expect(NO_STORE_CONTROL).toBe("private, no-store");
    // `s-maxage` would turn Cloudflare's stale-while-revalidate off.
    for (const value of Object.values(EDGE_CACHE_CONTROL)) expect(value).not.toContain("s-maxage");
  });
});

describe("getImageCacheHeaders", () => {
  it("lets browsers keep a composed image for a year, and the edge with the switch on", () => {
    expect(IMAGE_BROWSER_CACHE_CONTROL).toBe("public, max-age=31536000, immutable");
    expect(IMAGE_EDGE_CACHE_CONTROL).toBe("max-age=2592000, stale-while-revalidate=31536000");
    expect(IMAGE_EDGE_CACHE_CONTROL).not.toContain("s-maxage");
    expect(getImageCacheHeaders()).toEqual({
      "cache-control": IMAGE_BROWSER_CACHE_CONTROL,
      "cloudflare-cdn-cache-control": IMAGE_EDGE_CACHE_CONTROL
    });
    privateEnv.PAGE_CACHE = "";
    expect(getImageCacheHeaders()).toEqual({ "cache-control": IMAGE_BROWSER_CACHE_CONTROL });
  });

  it("keeps a picture without an optional layer five minutes, not immutable", () => {
    expect(IMAGE_PARTIAL_BROWSER_CACHE_CONTROL).toBe("public, max-age=300");
    expect(IMAGE_PARTIAL_EDGE_CACHE_CONTROL).toBe("max-age=300");
    expect(getPartialImageCacheHeaders()).toEqual({
      "cache-control": IMAGE_PARTIAL_BROWSER_CACHE_CONTROL,
      "cloudflare-cdn-cache-control": IMAGE_PARTIAL_EDGE_CACHE_CONTROL
    });
    privateEnv.PAGE_CACHE = "";
    expect(getPartialImageCacheHeaders()).toEqual({
      "cache-control": IMAGE_PARTIAL_BROWSER_CACHE_CONTROL
    });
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
    expect(response.headers.get("cache-tag")).toBe(PAGE_CACHE_TAG);
    expect(response.headers.has("vary")).toBe(false);
  });

  it("fails closed on a response it does not make cacheable", () => {
    const response = html({ status: 500 });
    expect(applyPageCache(pageEvent(), response)).toBe(response);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
    expect(response.headers.has("cache-tag")).toBe(false);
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
      expect(response.headers.has("cache-tag")).toBe(false);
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
    ["a GET document", request(), false, "/cards/[region]", "true", true],
    ["a HEAD document", request("HEAD"), false, "/cards/[region]", "true", true],
    ["an endpoint", request(), false, "/cards/[region]/data", "true", true],
    ["a data request of a page in the table", request(), true, "/cards/[region]", "true", true],
    ["a data request of an unclassified page", request(), true, "/new-page", "true", false],
    ["a data request without a route", request(), true, null, "true", false],
    [
      "a crawler's data request",
      request("GET", "Mozilla/5.0 (compatible; Discordbot/2.0)"),
      true,
      "/cards/[region]",
      "true",
      false
    ],
    [
      "a crawler",
      request("GET", "Mozilla/5.0 (compatible; Discordbot/2.0)"),
      false,
      "/",
      "true",
      false
    ],
    ["a POST", request("POST"), false, "/", "true", false],
    ["a GET with the switch off", request(), false, "/", "", false],
    ["a data request with the switch off", request(), true, "/", "", false],
    ["a GET with the switch false", request(), false, "/", "false", false]
  ])("holds %s: %s", (_name, req, isDataRequest, routeId, pageCache, eligible) => {
    privateEnv.PAGE_CACHE = pageCache;
    expect(isPageCacheEligible({ request: req, route: { id: routeId }, isDataRequest })).toBe(
      eligible
    );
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

describe("endpoint cache policies", () => {
  const endpointRouteIds = () => routeIdsWith(/(?:^|[/\\])\+server\.(?:ts|js)$/);
  const sourceOf = (routeId: string) => {
    const file = `${routesDirectory}${routeId}/+server`;
    return existsSync(`${file}.ts`)
      ? readFileSync(`${file}.ts`, "utf8")
      : readFileSync(`${file}.js`, "utf8");
  };

  it("lists every endpoint, so a new one cannot go uncached or cached unnoticed", () => {
    const routeIds = endpointRouteIds();
    expect(routeIds).toContain("/cards/[region]/data");
    expect(Object.keys(endpointCachePolicies).sort()).toEqual(routeIds);
  });

  it("answers through jsonForEdge exactly where the table allows the edge", () => {
    for (const [routeId, policy] of Object.entries(endpointCachePolicies)) {
      expect(sourceOf(routeId).includes("jsonForEdge("), routeId).toBe("tier" in policy);
    }
  });

  it("answers images through getImageCacheHeaders exactly where the table says", () => {
    for (const [routeId, policy] of Object.entries(endpointCachePolicies)) {
      expect(sourceOf(routeId).includes("getImageCacheHeaders()"), routeId).toBe("image" in policy);
    }
  });

  it("keeps every never-cached endpoint away from the edge helpers and public headers", () => {
    for (const [routeId, policy] of Object.entries(endpointCachePolicies)) {
      if (!("never" in policy)) continue;
      const source = sourceOf(routeId);
      expect(policy.never.length, routeId).toBeGreaterThan(0);
      expect(source, routeId).not.toMatch(/page-cache|getEdgeCacheHeaders|EDGE_CACHE/);
      expect(source, routeId).not.toMatch(/["'`]public\b/);
      // An own cache-control is allowed only with its reason in the table.
      expect(/["']cache-control["']/i.test(source), routeId).toBe(policy.ownHeader !== undefined);
    }
  });

  it("keeps event, gacha, show and notice data on the short tiers", () => {
    const tiers = Object.entries(endpointCachePolicies).flatMap(([routeId, policy]) =>
      "tier" in policy && policy.tier !== "catalogue" ? [`${policy.tier} ${routeId}`] : []
    );
    expect(tiers.sort()).toEqual([
      "live /api/gacha/[region]/[id]/probabilities",
      "live /event/[region]/[id]/rewards",
      "live /events/[region]/data",
      "live /gachas/[region]/data",
      "live /virtual-lives/[region]/data",
      "notices /api/notifications"
    ]);
  });
});

const endpointEvent = ({
  routeId = "/cards/[region]/data" as string | null,
  region = "jp" as string | undefined,
  search = "",
  locals = { pageCacheEligible: true } as App.Locals
} = {}): EndpointCacheEvent => ({
  route: { id: routeId },
  params: region === undefined ? {} : { region },
  url: new URL(`https://example.test/endpoint${search}`),
  locals
});

describe("jsonForEdge", () => {
  it.each([
    ["/cards/[region]/data", "catalogue"],
    ["/events/[region]/data", "live"],
    ["/api/notifications", "notices"]
  ] as const)("gives %s the %s edge headers", async (routeId, tier) => {
    const response = jsonForEdge(endpointEvent({ routeId }), { items: [1] });
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "application/json",
      ...getEdgeCacheHeaders(tier)
    });
    expect(response.headers.get("cache-tag")).toBe(PAGE_CACHE_TAG);
    await expect(response.text()).resolves.toBe('{"items":[1]}');
  });

  it("keeps its own headers and drops the switch-off ones when the switch is on", () => {
    const response = jsonForEdge(
      endpointEvent({ routeId: "/virtual-live/[region]/[id]/timeline/[setlistId]" }),
      {},
      { headers: { "x-content-type-options": "nosniff" }, offHeaders: { "cache-control": "x" } }
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE_CACHE_CONTROL.catalogue);
  });

  it.each([
    [
      "a degraded answer",
      endpointEvent({ locals: { pageCacheEligible: true, pageCache: "skip" } })
    ],
    ["a crawler or another ineligible request", endpointEvent({ locals: {} })],
    ["an unsupported region", endpointEvent({ region: "xx" })],
    ["an endpoint the edge never keeps", endpointEvent({ routeId: "/healthz", region: undefined })],
    ["an unlisted endpoint", endpointEvent({ routeId: "/new/data" })],
    ["a prototype key", endpointEvent({ routeId: "constructor" })],
    ["no route", endpointEvent({ routeId: null })],
    ["a page value the endpoint would rewrite", endpointEvent({ search: "?page=01" })],
    ["a page that is not a number", endpointEvent({ search: "?page=abc" })],
    ["a repeated page", endpointEvent({ search: "?page=2&page=3" })]
  ])("marks %s private, no-store", (_name, event) => {
    expect(
      getEndpointCacheHeaders(event, { items: [1] }, { "cache-control": "private, max-age=300" })
    ).toEqual(noStore);
  });

  const emptyPage = { items: [], pagination: { page: 1, hasNext: false } };
  it.each([
    ["an empty first page (a filter that matches nothing)", "/cards/[region]/data", "", true],
    ["an empty first page named explicitly", "/cards/[region]/data", "?page=1", true],
    ["an empty page past the last one", "/cards/[region]/data", "?page=9", false],
    ["a full later page", "/cards/[region]/data", "?page=9&full", true],
    [
      "an empty answer for an id that does not exist",
      "/missions/[region]/parameter-groups/[id]/levels",
      "",
      false
    ],
    ["honors past the last page", "/honors/[region]/data", "?page=4", false]
  ])("caches %s: %s", (_name, routeId, search, cacheable) => {
    const body = search.endsWith("&full")
      ? { ...emptyPage, items: [1] }
      : { ...emptyPage, bondsItems: [] };
    const headers = getEndpointCacheHeaders(
      endpointEvent({ routeId, search: search.replace("&full", "") }),
      body
    );
    expect(headers).toEqual(cacheable ? getEdgeCacheHeaders("catalogue") : noStore);
  });

  it("caches a later bonds honor page whose regular list is empty", () => {
    const body = { items: [], bondsItems: [{ id: 1 }] };
    expect(
      getEndpointCacheHeaders(
        endpointEvent({ routeId: "/honors/[region]/data", search: "?page=2" }),
        body
      )
    ).toEqual(getEdgeCacheHeaders("catalogue"));
  });

  it.each(["", "false"])("sends the switch-off headers when the switch is %j", async (value) => {
    privateEnv.PAGE_CACHE = value;
    const offHeaders = { "cache-control": "private, max-age=300" };
    const response = jsonForEdge(endpointEvent(), { ok: true }, { offHeaders });
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "application/json",
      ...offHeaders
    });
    expect(Object.fromEntries(jsonForEdge(endpointEvent(), [1]).headers)).toEqual({
      "content-type": "application/json"
    });
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

// `__data.json` bodies as SvelteKit 3 writes them (`@sveltejs/kit/src/runtime/server/data/
// index.js` and `page/data_serializer.js`): the nodes document ends with "\n"; a data node holds
// devalue output and its `uses`; each streamed promise is written as `["Promise",n]` and follows
// as one `chunk` line once it settles.
const layoutNode = '{"type":"data","data":[{"siteVersion":1},"1.2.3"],"uses":{}}';
const pageNode =
  '{"type":"data","data":[{"region":1,"items":2},"jp",[]],"uses":{"params":["region"]}}';
const streamingPageNode =
  '{"type":"data","data":[{"region":1,"catalogue":2},"jp",["Promise",3],1],"uses":{"params":["region"]}}';
const skipNode = '{"type":"skip"}';
const errorNode = '{"type":"error","error":{"message":"Internal Error"}}';
const dataDocument = (...nodes: string[]) => `{"type":"data","nodes":[${nodes.join(",")}]}\n`;
const twoPromiseNode =
  '{"type":"data","data":[{"catalogue":1,"filters":3},["Promise",2],1,["Promise",4],2],"uses":{}}';
// A promise that resolves to a value holding another promise: devalue writes the inner one inside
// the chunk, and its own chunk follows.
const nestingChunk = '{"type":"chunk","id":1,"data":[{"more":1},["Promise",2],2]}\n';
const nestedChunk = '{"type":"chunk","id":2,"data":[[]]}\n';
const resolvedChunk = '{"type":"chunk","id":1,"data":[{"items":1,"loadFailed":3},[2],{},false]}\n';
const rejectedChunk = '{"type":"chunk","id":1,"error":[{"message":1},"Internal Error"]}\n';
const redirectPayload = '{"type":"redirect","status":307,"location":"/cards/jp"}';

describe("isCompleteDataPayload", () => {
  it.each([
    ["every node with data", dataDocument(layoutNode, pageNode), true],
    ["a skipped layout", dataDocument(skipNode, pageNode), true],
    ["a level without a server load", dataDocument(layoutNode, "null"), true],
    [
      "a resolved streamed promise",
      dataDocument(skipNode, streamingPageNode) + resolvedChunk,
      true
    ],
    [
      "a node carrying slash",
      dataDocument(layoutNode, pageNode.replace(/}$/, ',"slash":"always"}')),
      true
    ],
    [
      "two promises",
      dataDocument(skipNode, twoPromiseNode) +
        resolvedChunk +
        resolvedChunk.replace('"id":1', '"id":2'),
      true
    ],
    [
      "chunks out of order",
      dataDocument(skipNode, twoPromiseNode) +
        resolvedChunk.replace('"id":1', '"id":2') +
        resolvedChunk,
      true
    ],
    [
      "a promise nested in a chunk",
      dataDocument(skipNode, streamingPageNode) + nestingChunk + nestedChunk,
      true
    ],
    [
      "a nested promise without its chunk",
      dataDocument(skipNode, streamingPageNode) + nestingChunk,
      false
    ],
    ["a skipped page", dataDocument(layoutNode, skipNode), false],
    ["a skipped nested layout", dataDocument(layoutNode, skipNode, pageNode), false],
    ["an error node", dataDocument(layoutNode, errorNode), false],
    ["a redirect", redirectPayload, false],
    [
      "a rejected streamed promise",
      dataDocument(skipNode, streamingPageNode) + rejectedChunk,
      false
    ],
    ["a promise still pending", dataDocument(skipNode, streamingPageNode), false],
    [
      "a chunk for no promise",
      dataDocument(skipNode, streamingPageNode) + resolvedChunk + resolvedChunk,
      false
    ],
    [
      "a chunk with another id",
      dataDocument(skipNode, streamingPageNode) + resolvedChunk.replace('"id":1', '"id":2'),
      false
    ],
    ["an error answer", '{"message":"Not Found"}', false],
    ["no nodes", '{"type":"data"}\n', false],
    ["a node of another type", dataDocument('{"type":"other"}'), false],
    ["a truncated body", dataDocument(layoutNode).slice(0, 20), false],
    ["an empty body", "", false]
  ])("reads %s as complete: %s", (_name, text, complete) => {
    expect(isCompleteDataPayload(text)).toBe(complete);
  });
});

describe("applyDataCache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const dataEvent = (overrides: Parameters<typeof pageEvent>[0] = {}) =>
    pageEvent({
      isDataRequest: true,
      locals: { pageCacheEligible: true, requestStartedAt: Date.now() },
      ...overrides
    });
  const kitHeaders = (contentType: string) => ({
    "content-type": contentType,
    "cache-control": "private, no-store",
    "x-sveltekit-version": "1.2.3"
  });
  const dataResponse = (text: string, status = 200) =>
    new Response(text, { status, headers: kitHeaders("application/json") });
  const streamOf = (...parts: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
        controller.close();
      }
    });
  const streamedResponse = (body: ReadableStream<Uint8Array>) =>
    new Response(body, { headers: kitHeaders("text/sveltekit-data") });

  it("gives a complete payload its route's edge headers and keeps the bytes", async () => {
    const text = dataDocument(layoutNode, pageNode);
    const response = await applyDataCache(dataEvent(), dataResponse(text));

    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toEqual({
      ...kitHeaders("application/json"),
      ...getEdgeCacheHeaders("catalogue")
    });
    expect(response.headers.get("cache-tag")).toBe(PAGE_CACHE_TAG);
    await expect(response.text()).resolves.toBe(text);
  });

  it("caches a streamed payload whose promises all resolved", async () => {
    const head = dataDocument(skipNode, streamingPageNode);
    const response = await applyDataCache(
      dataEvent({ routeId: "/events/[region]" }),
      streamedResponse(streamOf(head, resolvedChunk))
    );

    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE_CACHE_CONTROL.live);
    expect(response.headers.get("content-type")).toBe("text/sveltekit-data");
    await expect(response.text()).resolves.toBe(head + resolvedChunk);
  });

  it.each([
    ["an error node", dataDocument(layoutNode, errorNode)],
    ["a redirect", redirectPayload],
    ["a rejected promise", dataDocument(skipNode, streamingPageNode) + rejectedChunk]
  ])("keeps %s private, with the same bytes", async (_name, text) => {
    const response = await applyDataCache(dataEvent(), dataResponse(text));

    expect(Object.fromEntries(response.headers)).toEqual(kitHeaders("application/json"));
    await expect(response.text()).resolves.toBe(text);
  });

  it("streams a payload with a promise still pending on, uncached and unchanged", async () => {
    vi.useFakeTimers();
    const head = dataDocument(skipNode, streamingPageNode);
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller;
        controller.enqueue(new TextEncoder().encode(head));
      }
    });

    const applied = applyDataCache(dataEvent(), streamedResponse(body));
    await vi.advanceTimersByTimeAsync(PAGE_CACHE_HOLD_MS);
    const response = await applied;
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);

    source.enqueue(new TextEncoder().encode(resolvedChunk));
    source.close();
    await expect(response.text()).resolves.toBe(head + resolvedChunk);
  });

  it("keeps a page out of the cache when a load marks it while the body streams", async () => {
    const head = dataDocument(skipNode, streamingPageNode);
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller;
        controller.enqueue(new TextEncoder().encode(head));
      }
    });
    const event = dataEvent();

    const applied = applyDataCache(event, streamedResponse(body));
    // The streamed promise resolves to its fallback and its failure callback fires.
    event.locals.pageCache = "skip";
    source.enqueue(new TextEncoder().encode(resolvedChunk));
    source.close();
    const response = await applied;

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.text()).resolves.toBe(head + resolvedChunk);
  });

  it("buffers only for what is left of the request's hold budget", async () => {
    vi.useFakeTimers();
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller;
      }
    });
    const event = dataEvent({
      locals: { pageCacheEligible: true, requestStartedAt: Date.now() - 2000 }
    });
    let settled = false;

    const applied = applyDataCache(event, streamedResponse(body)).then((response) => {
      settled = true;
      return response;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const response = await applied;

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    source.close();
    await expect(response.text()).resolves.toBe("");
  });

  it("passes on a body that fails while it is read", async () => {
    const head = dataDocument(skipNode, streamingPageNode);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(head));
        controller.error(new Error("aborted"));
      }
    });

    const response = await applyDataCache(dataEvent(), streamedResponse(body));

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.text()).rejects.toThrow("aborted");
  });

  it("leaves a body over the size limit uncached and unchanged", async () => {
    const head = dataDocument(skipNode, streamingPageNode);
    const filler = `{"type":"chunk","id":1,"data":["${"x".repeat(DATA_CACHE_MAX_BYTES)}"]}\n`;

    const response = await applyDataCache(dataEvent(), streamedResponse(streamOf(head, filler)));

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
    expect(await response.text()).toBe(head + filler);
  });

  it.each([
    ["an unclassified page", dataEvent({ routeId: "/new-page" })],
    [
      "a crawler",
      dataEvent({ locals: { pageCacheEligible: false, requestStartedAt: Date.now() } })
    ],
    [
      "a degraded page",
      dataEvent({
        locals: { pageCacheEligible: true, pageCache: "skip", requestStartedAt: Date.now() }
      })
    ],
    [
      "a request whose hold budget is spent",
      dataEvent({
        locals: { pageCacheEligible: true, requestStartedAt: Date.now() - PAGE_CACHE_HOLD_MS }
      })
    ],
    ["a request without a start time", dataEvent({ locals: { pageCacheEligible: true } })],
    ["a POST", dataEvent({ method: "POST" })],
    ["a HEAD", dataEvent({ method: "HEAD" })],
    ["a document", pageEvent({ locals: { pageCacheEligible: true, requestStartedAt: Date.now() } })]
  ])("returns the response of %s untouched", async (_name, event) => {
    const original = dataResponse(dataDocument(layoutNode, pageNode));
    expect(await applyDataCache(event, original)).toBe(original);
  });

  it.each([
    ["a 404", dataResponse("{}", 404)],
    [
      "a cookie",
      new Response("{}", { headers: { ...kitHeaders("application/json"), "set-cookie": "a=1" } })
    ],
    [
      "another cache-control",
      new Response("{}", { headers: { "content-type": "application/json" } })
    ],
    ["HTML", new Response("<html>", { headers: kitHeaders("text/html") })],
    ["no body", new Response(null, { headers: kitHeaders("application/json") })]
  ])("returns a response with %s untouched", async (_name, original) => {
    expect(await applyDataCache(dataEvent(), original)).toBe(original);
  });

  it.each(["", "false"])("changes nothing when the switch is %j", async (value) => {
    privateEnv.PAGE_CACHE = value;
    const original = dataResponse(dataDocument(layoutNode, pageNode));
    expect(await applyDataCache(dataEvent(), original)).toBe(original);
  });
});
