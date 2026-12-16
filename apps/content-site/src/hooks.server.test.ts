import type { Handle } from "@sveltejs/kit/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER } from "@platform/i18n-runtime";
import { createI18nHeadScript } from "#lib/i18n/head-script.js";
import { createComposedImageHandler } from "#lib/server/composed-image.js";
import {
  getImageCacheHeaders,
  getPartialImageCacheHeaders,
  PAGE_CACHE_TAG
} from "#lib/server/page-cache.js";
import { handle } from "./hooks.server";

const privateEnv = vi.hoisted(() => ({ ROBOTS_NOINDEX: "", PAGE_CACHE: "" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get ROBOTS_NOINDEX() {
    return privateEnv.ROBOTS_NOINDEX;
  },
  get PAGE_CACHE() {
    return privateEnv.PAGE_CACHE;
  }
}));

type HandleInput = Parameters<Handle>[0];

const renderPage = async ({
  path = "/",
  localeCookie,
  acceptLanguage,
  chunks
}: {
  path?: string;
  localeCookie?: string;
  acceptLanguage?: string;
  chunks: string[];
}) => {
  const event = {
    cookies: { get: vi.fn().mockReturnValue(localeCookie) },
    request: new Request(`https://example.test${path}`, {
      headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
    }),
    url: new URL(`https://example.test${path}`),
    locals: {},
    isDataRequest: false
  } as unknown as HandleInput["event"];

  const resolve: HandleInput["resolve"] = async (_event, options) => {
    const transformPageChunk = options?.transformPageChunk;
    const transformedHtml = chunks
      .map(
        (chunk, index) =>
          transformPageChunk?.({ html: chunk, done: index === chunks.length - 1 }) ?? chunk
      )
      .join("");

    return new Response(transformedHtml, { headers: { "content-type": "text/html" } });
  };

  const response = await handle({ event, resolve });
  return { html: await response.text(), vary: response.headers.get("vary") };
};

const htmlDocument =
  '<!doctype html><html lang="en" dir="ltr"><head></head><body><main>content</main></body></html>';

describe("content-site visitor-neutral HTML", () => {
  it.each([
    ["a saved locale", { localeCookie: "ko-KR" }],
    ["a browser language", { acceptLanguage: "ja-JP,ja;q=0.9" }],
    ["nothing", {}]
  ])("renders the same English document for %s, without Vary", async (_name, visitor) => {
    await expect(renderPage({ ...visitor, chunks: [htmlDocument] })).resolves.toEqual({
      html: htmlDocument,
      vary: null
    });
  });

  it("writes the route's language script into the head once", async () => {
    const { html } = await renderPage({
      path: "/card/jp/1",
      localeCookie: "ja-JP",
      chunks: [
        `<head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</head>`,
        UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER
      ]
    });

    expect(html).toBe(
      `<head>${createI18nHeadScript("/card/jp/1")}</head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}`
    );
  });
});

describe("content-site list URLs without a region", () => {
  it("redirects to the preferred region before rendering", async () => {
    const cookies = new Map([["content_site_preferred_region", "tw"]]);
    const event = {
      cookies: { get: (name: string) => cookies.get(name) },
      request: new Request("https://example.test/musics?q=1"),
      url: new URL("https://example.test/musics?q=1")
    } as unknown as HandleInput["event"];
    const resolve = vi.fn<HandleInput["resolve"]>();

    const response = await handle({ event, resolve });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/musics/tw?q=1");
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe("content-site ROBOTS_NOINDEX switch", () => {
  afterEach(() => {
    privateEnv.ROBOTS_NOINDEX = "";
  });

  const pageEvent = (path = "/", acceptLanguage?: string) =>
    ({
      cookies: { get: () => undefined },
      request: new Request(`https://example.test${path}`, {
        headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
      }),
      url: new URL(`https://example.test${path}`),
      locals: {},
      isDataRequest: false
    }) as unknown as HandleInput["event"];
  const htmlPage: HandleInput["resolve"] = async () =>
    new Response("<html>", { headers: { "content-type": "text/html" } });

  it("marks page responses noindex when on, without adding Vary", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/", "ja"), resolve: htmlPage });

    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("vary")).toBeNull();
    await expect(response.text()).resolves.toBe("<html>");
  });

  it("marks the region-list redirect noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/cards/jp");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("copies a response with immutable headers without buffering its body", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("streamed"));
        controller.close();
      }
    });
    const original = new Response(body, {
      status: 203,
      statusText: "Proxied",
      headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
    const headers = original.headers;
    vi.spyOn(headers, "set").mockImplementation(() => {
      throw new TypeError("immutable");
    });

    const response = await handle({ event: pageEvent("/api/x"), resolve: async () => original });

    expect(response).not.toBe(original);
    expect(response.body).toBe(body);
    expect(response.status).toBe(203);
    expect(response.statusText).toBe("Proxied");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    await expect(response.text()).resolves.toBe("streamed");
  });

  it("marks a Response.redirect passthrough noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({
      event: pageEvent("/old"),
      resolve: async () => Response.redirect("https://example.test/new", 301)
    });

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://example.test/new");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each(["", "false"])("adds no header when the switch is %j", async (value) => {
    privateEnv.ROBOTS_NOINDEX = value;
    const original = new Response("<html>", { headers: { "content-type": "text/html" } });

    const page = await handle({ event: pageEvent(), resolve: async () => original });
    const redirect = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(page).toBe(original);
    expect(page.headers.has("x-robots-tag")).toBe(false);
    expect(redirect.headers.has("x-robots-tag")).toBe(false);
  });
});

describe("content-site PAGE_CACHE switch", () => {
  afterEach(() => {
    privateEnv.PAGE_CACHE = "";
    privateEnv.ROBOTS_NOINDEX = "";
  });

  const pageEvent = ({
    path = "/",
    routeId = "/",
    userAgent,
    locals = {},
    isDataRequest = false,
    method = "GET"
  }: {
    path?: string;
    routeId?: string;
    userAgent?: string;
    locals?: App.Locals;
    isDataRequest?: boolean;
    method?: string;
  } = {}) =>
    ({
      cookies: { get: () => "kr" },
      request: new Request(`https://example.test${path}`, {
        method,
        headers: userAgent ? { "user-agent": userAgent } : {}
      }),
      url: new URL(`https://example.test${path}`),
      route: { id: routeId },
      locals,
      isDataRequest
    }) as unknown as HandleInput["event"];
  const htmlPage: HandleInput["resolve"] = async () =>
    new Response("<html>", { headers: { "content-type": "text/html" } });

  it("lets the edge keep a page for every visitor, without Vary", async () => {
    privateEnv.PAGE_CACHE = "true";

    const home = await handle({ event: pageEvent(), resolve: htmlPage });
    const card = await handle({
      event: pageEvent({ path: "/card/jp/1", routeId: "/card/[region]/[id]" }),
      resolve: htmlPage
    });

    expect(home.headers.get("cache-control")).toBe("public, max-age=0");
    expect(home.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=60, stale-while-revalidate=3600"
    );
    expect(card.headers.get("cache-control")).toBe("public, max-age=0");
    expect(card.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=300, stale-while-revalidate=604800"
    );
    for (const response of [home, card]) {
      expect(response.headers.get("cache-tag")).toBe(PAGE_CACHE_TAG);
    }
    expect(home.headers.get("vary")).toBeNull();
  });

  it("fails closed on an error page, a redirect and an endpoint without a header", async () => {
    privateEnv.PAGE_CACHE = "true";

    const notFound = await handle({
      event: pageEvent({ path: "/missing", routeId: null as unknown as string }),
      resolve: async () =>
        new Response("<html>", { status: 404, headers: { "content-type": "text/html" } })
    });
    const redirect = await handle({
      event: pageEvent({ path: "/events/jp/list", routeId: "/events/[region]/list" }),
      resolve: async () => Response.redirect("https://example.test/events/jp", 308)
    });
    const endpoint = await handle({
      event: pageEvent({
        path: "/missions/jp/characters",
        routeId: "/missions/[region]/characters"
      }),
      resolve: async () => Response.json([])
    });
    const ownHeader = await handle({
      event: pageEvent({ path: "/healthz", routeId: "/healthz" }),
      resolve: async () => new Response("ok", { headers: { "cache-control": "no-store" } })
    });

    for (const response of [notFound, redirect, endpoint]) {
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
      expect(response.headers.has("cache-tag")).toBe(false);
    }
    expect(redirect.status).toBe(308);
    expect(ownHeader.headers.get("cache-control")).toBe("no-store");
  });

  it("keeps a link-preview crawler's page and a degraded page out of the cache", async () => {
    privateEnv.PAGE_CACHE = "true";

    const crawler = await handle({
      event: pageEvent({ userAgent: "Mozilla/5.0 (compatible; Discordbot/2.0)" }),
      resolve: htmlPage
    });
    const degraded = await handle({
      event: pageEvent({ locals: { pageCache: "skip" } }),
      resolve: htmlPage
    });

    for (const response of [crawler, degraded]) {
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.has("cache-tag")).toBe(false);
    }
  });

  it.each([
    ["a document request", {}, "true", true],
    ["a HEAD request", { method: "HEAD" }, "true", true],
    ["a client navigation (__data.json)", { isDataRequest: true }, "true", true],
    [
      "a client navigation of an unclassified page",
      { isDataRequest: true, routeId: "/new-page" },
      "true",
      false
    ],
    ["a link-preview crawler", { userAgent: "Discordbot/2.0" }, "true", false],
    ["a POST", { method: "POST" }, "true", false],
    ["any request with the switch off", {}, "", false]
  ] as const)(
    "tells the loads whether to hold for %s",
    async (_name, request, pageCache, eligible) => {
      privateEnv.PAGE_CACHE = pageCache;
      const event = pageEvent(request);
      let seen: boolean | undefined;

      await handle({
        event,
        resolve: async (resolved) => {
          seen = resolved.locals.pageCacheEligible;
          return new Response("<html>", { headers: { "content-type": "text/html" } });
        }
      });

      expect(seen).toBe(eligible);
    }
  );

  it("lets the edge keep a complete client-navigation payload, and no other", async () => {
    privateEnv.PAGE_CACHE = "true";
    const payload = (node: string) =>
      new Response(`{"type":"data","nodes":[{"type":"skip"},${node}]}\n`, {
        headers: { "content-type": "application/json", "cache-control": "private, no-store" }
      });
    const navigate = (node: string, routeId = "/cards/[region]") =>
      handle({
        event: pageEvent({ path: "/cards/jp/__data.json", routeId, isDataRequest: true }),
        resolve: async () => payload(node)
      });

    const complete = await navigate('{"type":"data","data":[{"items":1},[]],"uses":{}}');
    const failed = await navigate('{"type":"error","error":{"message":"Internal Error"}}');
    const unclassified = await navigate('{"type":"data","data":[{}],"uses":{}}', "/new-page");

    expect(complete.headers.get("cache-control")).toBe("public, max-age=0");
    expect(complete.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=300, stale-while-revalidate=604800"
    );
    expect(complete.headers.get("cache-tag")).toBe(PAGE_CACHE_TAG);
    await expect(complete.json()).resolves.toMatchObject({ type: "data" });
    for (const response of [failed, unclassified]) {
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
      expect(response.headers.has("cache-tag")).toBe(false);
    }
  });

  it("keeps the region-list redirect private and uncached", async () => {
    privateEnv.PAGE_CACHE = "true";

    const response = await handle({
      event: pageEvent({ path: "/cards", routeId: "/cards/[region]" }),
      resolve: vi.fn()
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sets both headers when ROBOTS_NOINDEX is on too", async () => {
    privateEnv.PAGE_CACHE = "true";
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent(), resolve: htmlPage });

    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toContain("max-age=60");
  });

  it("passes the composed image endpoint's answers through unchanged", async () => {
    privateEnv.PAGE_CACHE = "true";
    const imageHandler = createComposedImageHandler({
      renderer: {
        render: async () => ({
          body: new Uint8Array([1, 2, 3]),
          etag: '"etag"',
          contentType: "image/webp",
          complete: true,
          timing: { waitMs: 0, readMs: 0, queueMs: 0, drawMs: 0 }
        })
      },
      allowedReferers: "example.test",
      isEnabled: () => true
    });
    const path = "/img/card/thumbnail/jp/res001_no001_normal.webp?r=4&a=cool&v=3";
    const resolveImage: HandleInput["resolve"] = vi.fn(async (event, options) => {
      expect(options?.transformPageChunk?.({ html: "<p>", done: true })).toBe("<p>");
      return imageHandler({
        request: event.request,
        url: event.url,
        cacheHeaders: getImageCacheHeaders(),
        partialCacheHeaders: getPartialImageCacheHeaders()
      });
    });

    for (const userAgent of [undefined, "Mozilla/5.0 (compatible; Discordbot/2.0)"]) {
      const response = await handle({
        event: pageEvent({ path, routeId: "/img/[...path]", userAgent }),
        resolve: resolveImage
      });
      expect(response.status).toBe(200);
      expect(Object.fromEntries(response.headers)).toEqual({
        "cache-control": "public, max-age=31536000, immutable",
        "cloudflare-cdn-cache-control": "max-age=2592000, stale-while-revalidate=31536000",
        "content-length": "3",
        "content-type": "image/webp",
        etag: '"etag"',
        "server-timing": "wait;dur=0.0, read;dur=0.0, queue;dur=0.0, draw;dur=0.0"
      });
      // Versioned pictures are left out of the post-deploy purge by tag.
      expect(response.headers.has("cache-tag")).toBe(false);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    }

    const refused = await handle({
      event: {
        ...pageEvent({ path, routeId: "/img/[...path]" }),
        request: new Request(`https://example.test${path}`, {
          headers: { referer: "https://hotlinker.test/" }
        })
      } as HandleInput["event"],
      resolve: resolveImage
    });
    expect(refused.status).toBe(403);
    expect(refused.headers.get("cache-control")).toBe("private, no-store");
    expect(refused.headers.has("cloudflare-cdn-cache-control")).toBe(false);
    expect(refused.headers.has("cache-tag")).toBe(false);
  });

  it.each(["", "false"])("adds no cache header when the switch is %j", async (value) => {
    privateEnv.PAGE_CACHE = value;
    const original = new Response("<html>", { headers: { "content-type": "text/html" } });

    const response = await handle({
      event: pageEvent({ userAgent: "Discordbot", locals: { pageCache: "skip" } }),
      resolve: async () => original
    });

    expect(response).toBe(original);
    expect(response.headers.has("cache-control")).toBe(false);
    expect(response.headers.has("cache-tag")).toBe(false);

    const notFound = await handle({
      event: pageEvent({ path: "/missing", routeId: null as unknown as string }),
      resolve: async () => new Response("<html>", { status: 404 })
    });
    expect(notFound.headers.has("cache-control")).toBe(false);
  });
});
