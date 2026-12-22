import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ PAGE_CACHE: "true" }));
vi.mock("$app/env/private", () => ({
  get PAGE_CACHE() {
    return env.PAGE_CACHE;
  }
}));

import {
  applyEdgeCache,
  CDN_CACHE_CONTROL_HEADER,
  composedImageCacheHeaders,
  EDGE_CACHE_CONTROL,
  EDGE_CACHE_TAG,
  EDGE_HOLD_MAX_BYTES,
  EDGE_HOLD_MS,
  endpointPolicies,
  isCompleteDataPayload,
  NO_STORE_CONTROL,
  pageTiers,
  redirectPageRoutes,
  uncachedPageRoutes,
  skipEdgeCache,
  withHeaders,
  type EdgeCacheEvent
} from "./page-cache.js";
import { request, resetRequest } from "#lib/test/app-server.js";

const routeIdOf = (file: string): string =>
  file
    .replace(/^\/src\/routes/, "")
    .replace(/\/\+(page|page\.server|server)\.ts$|\/\+page\.svelte$/, "") || "/";

const pageFiles = Object.keys({
  ...import.meta.glob("/src/routes/**/+page.svelte"),
  ...import.meta.glob("/src/routes/**/+page.server.ts")
});
const endpointFiles = Object.keys(import.meta.glob("/src/routes/**/+server.ts"));

const event = (
  routeId: string | null,
  options: { method?: string; data?: boolean; locals?: App.Locals; url?: string } = {}
): EdgeCacheEvent => ({
  request: new Request(options.url ?? "https://neo.test/", { method: options.method ?? "GET" }),
  route: { id: routeId },
  locals: options.locals ?? {},
  isDataRequest: options.data ?? false
});

const html = (status = 200, headers: Record<string, string> = {}) =>
  new Response("<!doctype html><p>page</p>", {
    status,
    headers: { "content-type": "text/html", ...headers }
  });

const data = (body: string) =>
  new Response(body, {
    headers: { "content-type": "text/sveltekit-data", "cache-control": NO_STORE_CONTROL }
  });

const endpoint = (status = 200, cacheControl?: string) =>
  new Response(JSON.stringify({ ok: true }), {
    status,
    headers: {
      "content-type": "application/json",
      ...(cacheControl === undefined ? {} : { "cache-control": cacheControl })
    }
  });

const edge = (tier: keyof typeof EDGE_CACHE_CONTROL) => ({
  "cache-control": "public, max-age=0",
  [CDN_CACHE_CONTROL_HEADER]: EDGE_CACHE_CONTROL[tier],
  "cache-tag": `${EDGE_CACHE_TAG},${EDGE_CACHE_TAG}-neo.test`
});

const headersOf = async (response: Promise<Response>) => {
  const answer = await response;
  return {
    "cache-control": answer.headers.get("cache-control"),
    [CDN_CACHE_CONTROL_HEADER]: answer.headers.get(CDN_CACHE_CONTROL_HEADER) ?? undefined,
    "cache-tag": answer.headers.get("cache-tag") ?? undefined
  };
};

const noStore = {
  "cache-control": NO_STORE_CONTROL,
  [CDN_CACHE_CONTROL_HEADER]: undefined,
  "cache-tag": undefined
};

afterEach(() => {
  env.PAGE_CACHE = "true";
  resetRequest();
  vi.useRealTimers();
});

describe("route tables", () => {
  it("classify every page route exactly once", () => {
    const routes = [...new Set(pageFiles.map(routeIdOf))].sort();
    const classified = [
      ...Object.keys(pageTiers),
      ...redirectPageRoutes,
      ...Object.keys(uncachedPageRoutes)
    ].sort();
    expect(classified).toEqual(routes);
  });

  it("give every endpoint a policy", () => {
    expect(Object.keys(endpointPolicies).sort()).toEqual(endpointFiles.map(routeIdOf).sort());
  });
});

describe("applyEdgeCache", () => {
  it("changes nothing while PAGE_CACHE is off", async () => {
    env.PAGE_CACHE = "";
    const response = html();
    expect(await applyEdgeCache(event("/"), response, Date.now())).toBe(response);
  });

  it("lets the edge keep a page's complete HTML by its tier", async () => {
    const answer = await applyEdgeCache(event("/"), html(), Date.now());
    expect(await answer.text()).toBe("<!doctype html><p>page</p>");
    expect(await headersOf(Promise.resolve(answer))).toEqual(edge("live"));
    expect(
      await headersOf(applyEdgeCache(event("/card/[region]/[id]"), html(), Date.now()))
    ).toEqual(edge("catalogue"));
  });

  it("keeps failed, marked and personal answers off the edge", async () => {
    const skipped = event("/", { locals: { edgeCache: "skip" } });
    expect(await headersOf(applyEdgeCache(skipped, html(), Date.now()))).toEqual(noStore);
    expect(await headersOf(applyEdgeCache(event("/"), html(503), Date.now()))).toEqual(noStore);
    const fresh = event("/", { url: "https://neo.test/?fresh=lfls" });
    expect(await headersOf(applyEdgeCache(fresh, html(), Date.now()))).toEqual(noStore);
    const cookie = html(200, { "set-cookie": "a=b" });
    expect(await headersOf(applyEdgeCache(event("/"), cookie, Date.now()))).toEqual(noStore);
    expect(await headersOf(applyEdgeCache(event(null), html(404), Date.now()))).toEqual(noStore);
  });

  it("checks a mark made while the body streamed", async () => {
    const locals: App.Locals = {};
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("<p>"));
        setTimeout(() => {
          locals.edgeCache = "skip";
          controller.close();
        }, 5);
      }
    });
    const response = new Response(body, { headers: { "content-type": "text/html" } });
    const answer = applyEdgeCache(event("/library", { locals }), response, Date.now());
    expect(await headersOf(answer)).toEqual(noStore);
  });

  it("streams a page on uncached once the hold runs out", async () => {
    const answer = await applyEdgeCache(event("/"), html(), Date.now() - EDGE_HOLD_MS);
    expect(await answer.text()).toBe("<!doctype html><p>page</p>");
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
  });

  it("caches a legacy page's permanent redirect", async () => {
    const moved = () => new Response(null, { status: 308, headers: { location: "/library" } });
    expect(
      await headersOf(applyEdgeCache(event("/cards/[[region]]"), moved(), Date.now()))
    ).toEqual(edge("catalogue"));
    expect(await headersOf(applyEdgeCache(event("/me"), moved(), Date.now()))).toEqual(noStore);
  });

  it("lets the edge keep complete layer data", async () => {
    const complete = '{"type":"data","nodes":[{"type":"skip"},{"type":"data","data":[{}]}]}\n';
    const answer = applyEdgeCache(event("/me", { data: true }), data(complete), Date.now());
    expect(await headersOf(answer)).toEqual(edge("catalogue"));
    const partial = '{"type":"data","nodes":[null,{"type":"skip"}]}\n';
    const kept = applyEdgeCache(event("/me", { data: true }), data(partial), Date.now());
    expect(await headersOf(kept)).toEqual(noStore);
  });

  it("gives an endpoint's shareable answer its tier", async () => {
    const shared = endpoint(200, "public, max-age=600");
    expect(
      await headersOf(applyEdgeCache(event("/api/me/[region]/cards"), shared, Date.now()))
    ).toEqual(edge("catalogue"));
    const ranking = endpoint(200, "public, max-age=30");
    expect(
      await headersOf(
        applyEdgeCache(event("/api/ranking/[region]/[id]/latest"), ranking, Date.now())
      )
    ).toEqual(edge("ranking"));
  });

  it("keeps an endpoint's fallback and errors off the edge", async () => {
    const marked = event("/api/schedule/[region]", { locals: { edgeCache: "skip" } });
    const fallback = endpoint(200, "public, max-age=300");
    expect(await headersOf(applyEdgeCache(marked, fallback, Date.now()))).toEqual(noStore);
    const failed = endpoint(503);
    expect(
      await headersOf(applyEdgeCache(event("/api/schedule/[region]"), failed, Date.now()))
    ).toEqual(noStore);
    const probe = new Response("ok", { headers: { "cache-control": "no-store" } });
    expect(
      (await applyEdgeCache(event("/healthz"), probe, Date.now())).headers.get("cache-control")
    ).toBe("no-store");
  });

  it("leaves writes alone", async () => {
    const response = endpoint(200, "public, max-age=60");
    expect(await applyEdgeCache(event("/library/more", { method: "POST" }), response, 0)).toBe(
      response
    );
  });
});

describe("isCompleteDataPayload", () => {
  it("needs every streamed promise resolved", () => {
    const head = '{"type":"data","nodes":[null,{"type":"data","data":[{"a":1},["Promise",1]]}]}';
    expect(isCompleteDataPayload(`${head}\n`)).toBe(false);
    expect(isCompleteDataPayload(`${head}\n{"type":"chunk","id":1,"data":[1]}\n`)).toBe(true);
    expect(isCompleteDataPayload(`${head}\n{"type":"chunk","id":1,"error":{}}\n`)).toBe(false);
    expect(isCompleteDataPayload('{"type":"redirect","location":"/"}')).toBe(false);
  });
});

describe("composedImageCacheHeaders", () => {
  it("keeps complete pictures for 30 days and partial ones for five minutes", () => {
    expect(composedImageCacheHeaders(true)).toEqual({
      [CDN_CACHE_CONTROL_HEADER]: "max-age=2592000, stale-while-revalidate=31536000"
    });
    expect(composedImageCacheHeaders(false)).toEqual({ [CDN_CACHE_CONTROL_HEADER]: "max-age=300" });
    env.PAGE_CACHE = "false";
    expect(composedImageCacheHeaders(true)).toEqual({});
  });
});

describe("skipEdgeCache", () => {
  it("marks the current request", () => {
    skipEdgeCache();
    expect(request.locals.edgeCache).toBe("skip");
  });
});

describe("applyEdgeCache holds", () => {
  const chunked = (chunks: Uint8Array[], onPull?: () => Promise<void>) => {
    let index = 0;
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        await onPull?.();
        const chunk = chunks[index++];
        if (chunk) controller.enqueue(chunk);
        else controller.close();
      }
    });
  };
  const htmlOf = (body: ReadableStream<Uint8Array>) =>
    new Response(body, { headers: { "content-type": "text/html" } });

  it("joins a body that arrives in several chunks", async () => {
    const encoder = new TextEncoder();
    const answer = await applyEdgeCache(
      event("/"),
      htmlOf(chunked([encoder.encode("<p>one "), encoder.encode("two</p>")])),
      Date.now()
    );
    expect(await answer.text()).toBe("<p>one two</p>");
    expect(await headersOf(Promise.resolve(answer))).toEqual(edge("live"));
  });

  it("streams a body larger than the hold limit on uncached, whole", async () => {
    const big = new Uint8Array(EDGE_HOLD_MAX_BYTES + 1).fill(97);
    const answer = await applyEdgeCache(
      event("/"),
      htmlOf(chunked([big, new TextEncoder().encode("tail")])),
      Date.now()
    );
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(answer.headers.get(CDN_CACHE_CONTROL_HEADER)).toBeNull();
    const text = await answer.text();
    expect(text).toHaveLength(EDGE_HOLD_MAX_BYTES + 1 + 4);
    expect(text.endsWith("aatail")).toBe(true);
  });

  it("streams a body that is too slow on uncached, keeping the bytes already read", async () => {
    vi.useFakeTimers();
    const encoder = new TextEncoder();
    let pulls = 0;
    const slow = chunked([encoder.encode("<p>fast "), encoder.encode("slow</p>")], async () => {
      if (++pulls === 2) await new Promise((resolve) => setTimeout(resolve, EDGE_HOLD_MS * 2));
    });
    const pending = applyEdgeCache(event("/"), htmlOf(slow), Date.now());
    await vi.advanceTimersByTimeAsync(EDGE_HOLD_MS);
    const answer = await pending;
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    const text = answer.text();
    await vi.advanceTimersByTimeAsync(EDGE_HOLD_MS * 2);
    expect(await text).toBe("<p>fast slow</p>");
  });

  it("streams a body whose read fails on uncached", async () => {
    const failing = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("reset"));
      }
    });
    const answer = await applyEdgeCache(event("/"), htmlOf(failing), Date.now());
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    await expect(answer.text()).rejects.toThrow("reset");
  });

  it("passes cancel on to the body it streams on", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      pull: () => new Promise(() => undefined),
      cancel
    });
    const answer = await applyEdgeCache(event("/"), htmlOf(body), Date.now() - EDGE_HOLD_MS);
    await answer.body!.cancel("done");
    expect(cancel).toHaveBeenCalledWith("done");
  });

  it("does not wait for complete layer data when the hold is spent", async () => {
    const complete = '{"type":"data","nodes":[null]}\n';
    const answer = await applyEdgeCache(
      event("/me", { data: true }),
      data(complete),
      Date.now() - EDGE_HOLD_MS
    );
    // Layer data already says `private, no-store`; the unkept copy keeps its headers.
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(answer.headers.get(CDN_CACHE_CONTROL_HEADER)).toBeNull();
    expect(await answer.text()).toBe(complete);
  });

  it("keeps layer data with a mismatched promise count off the edge", async () => {
    const head = '{"type":"data","nodes":[null,{"type":"data","data":[["Promise",1]]}]}';
    const answer = applyEdgeCache(event("/me", { data: true }), data(`${head}\n`), Date.now());
    expect(await headersOf(answer)).toMatchObject({ "cache-control": NO_STORE_CONTROL });
  });
});

describe("edge plans for other requests", () => {
  it("does not keep layer data of a page outside the tables or a non-200 data answer", async () => {
    const payload = '{"type":"data","nodes":[null]}\n';
    const untiered = await applyEdgeCache(event("/nowhere", { data: true }), data(payload), 0);
    expect(untiered.headers.get(CDN_CACHE_CONTROL_HEADER)).toBeNull();
    const failed = new Response(payload, {
      status: 500,
      headers: { "content-type": "text/sveltekit-data" }
    });
    expect(
      (await applyEdgeCache(event("/me", { data: true }), failed, Date.now())).headers.get(
        CDN_CACHE_CONTROL_HEADER
      )
    ).toBeNull();
    const json = new Response(payload, { headers: { "content-type": "text/plain" } });
    expect(
      (await applyEdgeCache(event("/me", { data: true }), json, Date.now())).headers.get(
        CDN_CACHE_CONTROL_HEADER
      )
    ).toBeNull();
  });

  it("leaves a page's own cache-control alone", async () => {
    const own = html(200, { "cache-control": "private, max-age=5" });
    expect(await applyEdgeCache(event("/"), own, Date.now())).toBe(own);
  });

  it("marks a page that is not HTML, or a HEAD request, without holding the body", async () => {
    const image = new Response("x", { headers: { "content-type": "image/png" } });
    expect(await headersOf(applyEdgeCache(event("/"), image, Date.now()))).toEqual(noStore);
    expect(
      await headersOf(applyEdgeCache(event("/", { method: "HEAD" }), html(), Date.now()))
    ).toEqual(edge("live"));
  });

  it("keeps an endpoint answer with a private header of its own, and caches a 204", async () => {
    const own = endpoint(200, "private, max-age=5");
    expect(await applyEdgeCache(event("/api/list/[cat]"), own, Date.now())).toBe(own);
    const empty = new Response(null, {
      status: 204,
      headers: { "cache-control": "public, max-age=30" }
    });
    expect(
      await headersOf(applyEdgeCache(event("/api/ranking/[region]/[id]/latest"), empty, 0))
    ).toEqual(edge("ranking"));
    const cookie = new Response("{}", {
      headers: { "cache-control": "public, max-age=30", "set-cookie": "a=b" }
    });
    expect(await headersOf(applyEdgeCache(event("/api/list/[cat]"), cookie, 0))).toEqual(noStore);
  });

  it("leaves image endpoints to set their own headers", async () => {
    const picture = new Response("png", { headers: { "content-type": "image/png" } });
    expect(await applyEdgeCache(event("/img/[...path]"), picture, Date.now())).toBe(picture);
  });
});

describe("withHeaders", () => {
  it("sets headers on a mutable response in place", () => {
    const response = new Response("ok");
    expect(withHeaders(response, { "x-a": "1" })).toBe(response);
    expect(response.headers.get("x-a")).toBe("1");
  });

  it("copies a response whose headers are immutable", () => {
    const redirect = Response.redirect("https://neo.test/library", 308);
    const copy = withHeaders(redirect, { "x-a": "1" });
    expect(copy).not.toBe(redirect);
    expect(copy.status).toBe(308);
    expect(copy.headers.get("location")).toBe("https://neo.test/library");
    expect(copy.headers.get("x-a")).toBe("1");
  });
});

describe("isCompleteDataPayload nodes", () => {
  it("rejects unparsable bodies, error nodes and skipped page nodes", () => {
    expect(isCompleteDataPayload("not json")).toBe(false);
    expect(isCompleteDataPayload('{"type":"data","nodes":"x"}')).toBe(false);
    expect(isCompleteDataPayload('{"type":"data","nodes":[{"type":"error"}]}')).toBe(false);
    expect(isCompleteDataPayload('{"type":"data","nodes":[null,{"type":"skip"}]}')).toBe(false);
    expect(isCompleteDataPayload('{"type":"data","nodes":[{"type":"skip"}]}')).toBe(true);
    expect(isCompleteDataPayload("[1]")).toBe(false);
  });

  it("rejects a repeated or out-of-range chunk id and an unparsable chunk", () => {
    const head =
      '{"type":"data","nodes":[null,{"type":"data","data":[["Promise",1],["Promise",2]]}]}';
    const chunk = (id: number) => `{"type":"chunk","id":${id},"data":[1]}`;
    expect(isCompleteDataPayload(`${head}\n${chunk(1)}\n${chunk(2)}\n`)).toBe(true);
    expect(isCompleteDataPayload(`${head}\n${chunk(1)}\n${chunk(1)}\n`)).toBe(false);
    expect(isCompleteDataPayload(`${head}\n${chunk(1)}\n${chunk(3)}\n`)).toBe(false);
    expect(isCompleteDataPayload(`${head}\n${chunk(1)}\n{oops\n`)).toBe(false);
  });
});
