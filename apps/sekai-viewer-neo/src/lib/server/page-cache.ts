import { PAGE_CACHE } from "$app/env/private";
import { getRequestEvent } from "$app/server";

/**
 * Edge caching (`PAGE_CACHE`): Cloudflare keeps the HTML of pages, the `__data.json` of layers
 * and client navigations, this site's own endpoints and the legacy redirects, so most requests
 * never reach the single origin. Every URL renders the same for every visitor (the browser
 * applies the visitor's settings, `#lib/view-query`), and only complete, successful answers are
 * kept. See DESIGN.md › Edge caching and `docs/viewer-implementation/helm-deployments.md`.
 */

export type EdgeTier = "live" | "catalogue" | "ranking";

/**
 * `Cloudflare-CDN-Cache-Control` by tier: how long the edge serves an answer fresh, then how long
 * it may serve it stale while it fetches a new one in the background. Cloudflare reads only this
 * header for its own cache; `s-maxage` is not used because it turns `stale-while-revalidate` off.
 */
export const EDGE_CACHE_CONTROL: Readonly<Record<EdgeTier, string>> = {
  live: "max-age=60, stale-while-revalidate=3600",
  catalogue: "max-age=300, stale-while-revalidate=604800",
  ranking: "max-age=30, stale-while-revalidate=60"
};

export const CDN_CACHE_CONTROL_HEADER = "cloudflare-cdn-cache-control";

/** `cache-control` of an edge-cached answer: browsers ask the edge again every time. */
export const EDGE_CACHED_BROWSER_CONTROL = "public, max-age=0";

/** `cache-control` of an answer nobody may keep. */
export const NO_STORE_CONTROL = "private, no-store";

/**
 * The `Cache-Tag` of every page, data and endpoint answer the edge keeps, so a deploy purges them
 * by tag and leaves the composed pictures (`/img/…`, untagged, versioned URLs) cached. Staging and
 * production share a zone, so each answer also names its host: a deploy purges
 * `neo-pages-<host>` only (the chart's `edgePurge` job).
 */
export const EDGE_CACHE_TAG = "neo-pages";

/**
 * The query parameter a page reloads itself with when its build's files are gone (`src/app.html` ›
 * `#neo-build-skew`): the edge holds no page with it, so the origin answers, and that answer is
 * not kept.
 */
export const FRESH_PARAM = "fresh";

/** A composed picture's edge lifetime: its URL names its inputs and its composition version. */
export const IMAGE_EDGE_CACHE_CONTROL = "max-age=2592000, stale-while-revalidate=31536000";

/** A picture drawn without an optional layer changes once the layer appears: five minutes. */
export const IMAGE_PARTIAL_EDGE_CACHE_CONTROL = "max-age=300";

/** How long an answer the edge may keep is held to complete before it is sent. */
export const EDGE_HOLD_MS = 3000;

/** The largest body held for the edge; a larger one streams on uncached. */
export const EDGE_HOLD_MAX_BYTES = 4 * 1024 * 1024;

/**
 * The tier of every page route. A route missing here is never cached; `page-cache.test.ts` fails
 * when a page route is in neither this table, `redirectPageRoutes` nor `uncachedPageRoutes`.
 */
export const pageTiers: Readonly<Record<string, EdgeTier>> = {
  "/": "live",
  "/admin": "catalogue",
  "/event/[region]/[id]": "live",
  "/gacha/[region]/[id]": "live",
  "/gacha/[region]/[id]/pool": "live",
  "/library": "live",
  "/live/[region]/[id]": "live",
  "/card/[region]/[id]": "catalogue",
  "/characters": "catalogue",
  "/costume/[region]/[id]": "catalogue",
  "/me": "catalogue",
  "/model/[key]": "catalogue",
  "/music/[region]/[id]": "catalogue",
  "/mysekai/fixture/[region]/[id]": "catalogue",
  "/mysekai/material/[region]/[id]": "catalogue",
  "/player": "catalogue",
  "/redeem": "catalogue",
  "/story/[region]/[kind]/[key]": "catalogue",
  "/support": "live",
  "/unit/[region]/[unit]": "catalogue",
  "/updates": "catalogue",
  "/vote": "ranking"
};

/** Page routes the edge never keeps, with the reason. */
export const uncachedPageRoutes: Readonly<Record<string, string>> = {
  "/link/patreon": "Patreon's answer to one visitor is in its query"
};

/**
 * Page routes that only redirect (the old sites' pages, `#lib/server/legacy-routes` and
 * `#lib/server/old-sites`). Their permanent redirects name the same place for everyone, so the
 * edge keeps them like a catalogue page; the temporary ones (307) are not kept.
 */
export const redirectPageRoutes: readonly string[] = [
  "/cards/[[region]]",
  "/character/[region]/[id]",
  "/characters/[region]",
  "/chibi",
  "/chibi/[modelName]",
  "/comics/[[region]]",
  "/costumes/[[region]]",
  "/events/[[region]]",
  "/events/[region]/list",
  "/find",
  "/gachas/[[region]]",
  "/honors/[[region]]",
  "/live2d",
  "/live2d/[modelId]",
  "/live2d/story-reader/[region]/[storyType]/[storyId]",
  "/missions/[[region]]",
  "/music-recommender",
  "/musics/[[region]]",
  "/mysekai/fixtures/[[region]]",
  "/mysekai/materials/[[region]]",
  "/mysekai/photo-frames/[[region]]",
  "/mysekai/shop/[[region]]",
  "/mysekai/soundtracks/[[region]]",
  "/news/[[region]]",
  "/stamps/[[region]]",
  "/story-reader",
  "/story-reader/[region]/[storyType]/[storyId]",
  "/story-reader/[storyType]",
  "/tracker/[[region]]",
  "/virtual-live/[region]/[id]",
  "/virtual-lives/[[region]]"
];

/**
 * The edge policy of every `+server.ts` route: a tier, `image` (the answer sets its own headers,
 * such as `composedImageCacheHeaders`), or `never` with the reason. An endpoint marks a successful answer
 * as shareable with `cache-control: public, …`; only such an answer gets its tier. A route
 * missing here is never cached; `page-cache.test.ts` fails when one is left out.
 */
export type EndpointPolicy = { tier: EdgeTier } | { image: true } | { never: string };

export const endpointPolicies: Readonly<Record<string, EndpointPolicy>> = {
  "/api/account/admin/[...path]": { never: "admin: asked with an admin's token" },
  "/api/account/data": { never: "account data: one visitor's, sent with their token" },
  "/api/account/entitlements": { never: "entitlements: one visitor's, read with their token" },
  "/api/account/links": { never: "supporter links: one visitor's, read with their token" },
  "/api/account/links/[provider]": { never: "supporter links: changed with a visitor's token" },
  "/api/account/links/[provider]/start": { never: "supporter links: asked with a visitor's token" },
  "/api/account/supporter-list": { never: "supporter list: changed with a visitor's token" },
  "/api/account/tickets": { never: "supporter tickets: one visitor's, read with their token" },
  "/api/account/tickets/[id]/[action]": { never: "supporter tickets: used with their token" },
  "/api/account/tickets/redeem": { never: "supporter tickets: used with a visitor's token" },
  "/api/account/votes": { never: "votes: one visitor's, read with their token" },
  "/api/account/votes/[id]": { never: "votes: cast with a visitor's token" },
  "/api/available/[region]/[kind]/[id]": { tier: "catalogue" },
  "/api/card/[region]/[id]/gachas": { tier: "live" },
  "/api/card/[region]/[id]/own": { tier: "catalogue" },
  "/api/character3d/[region]": { tier: "catalogue" },
  "/api/list/[cat]": { tier: "catalogue" },
  "/api/me/[region]/cards": { tier: "catalogue" },
  "/api/me/[region]/compare": { tier: "catalogue" },
  "/api/me/[region]/song-levels": { tier: "catalogue" },
  "/api/me/[region]/songs": { tier: "catalogue" },
  "/api/me/[region]/wanted": { tier: "live" },
  "/api/now/[region]/event-bonus": { tier: "live" },
  "/api/now/[region]/latest-card": { tier: "live" },
  "/api/player/[region]/song/[id]": { tier: "catalogue" },
  "/api/player/[region]/songs": { tier: "catalogue" },
  "/api/push/key": { never: "push key: read only when a visitor turns reminders on" },
  "/api/push/subscription": { never: "push subscription: one browser's settings" },
  "/api/polls": { tier: "ranking" },
  "/api/ranking/[region]/[id]": { tier: "ranking" },
  "/api/ranking/[region]/[id]/forecast": { tier: "ranking" },
  "/api/ranking/[region]/[id]/latest": { tier: "ranking" },
  "/api/ranking/[region]/events": { tier: "live" },
  "/api/schedule/[region]": { tier: "live" },
  "/api/supporters/avatars/[id]": { image: true },
  "/api/supporters/top": { tier: "live" },
  "/api/visitor/country": { never: "visitor country: one visitor's location" },
  "/event/[region]/[id]/pick": { tier: "live" },
  "/event/[region]/[id]/team": { tier: "live" },
  "/healthz": { never: "container probe: it must reach the pod" },
  "/img/[...path]": { image: true },
  "/library/more": { tier: "live" }
};

export const isEdgeCacheEnabled = (): boolean => PAGE_CACHE === "true";

/** The edge headers of an answer of `tier`, tagged `EDGE_CACHE_TAG` and with `host`'s own tag. */
export const edgeCacheHeaders = (tier: EdgeTier, host: string): Record<string, string> => ({
  "cache-control": EDGE_CACHED_BROWSER_CONTROL,
  [CDN_CACHE_CONTROL_HEADER]: EDGE_CACHE_CONTROL[tier],
  "cache-tag": `${EDGE_CACHE_TAG},${EDGE_CACHE_TAG}-${host}`
});

/** The extra headers of a composed picture's 200 and 304 answers while edge caching is on. */
export const composedImageCacheHeaders = (complete: boolean): Record<string, string> =>
  isEdgeCacheEnabled()
    ? {
        [CDN_CACHE_CONTROL_HEADER]: complete
          ? IMAGE_EDGE_CACHE_CONTROL
          : IMAGE_PARTIAL_EDGE_CACHE_CONTROL
      }
    : {};

/**
 * Marks the current request's answer as not for the edge: a load or an endpoint rendered a
 * fallback for a failed request (`optional`, an empty list, a missing section). Outside a
 * request it does nothing.
 */
export const skipEdgeCache = (): void => {
  try {
    getRequestEvent().locals.edgeCache = "skip";
  } catch {
    // Not inside a request (a shared refresh started by an earlier one).
  }
};

/** The parts of a request that decide its cache headers. */
export type EdgeCacheEvent = {
  request: Request;
  route: { id: string | null };
  locals: App.Locals;
  isDataRequest: boolean;
};

type Plan =
  | { kind: "keep" }
  | { kind: "headers"; headers: Record<string, string> }
  | { kind: "hold"; tier: EdgeTier; data: boolean };

const isRead = (request: Request): boolean => request.method === "GET" || request.method === "HEAD";

const hostOf = (event: EdgeCacheEvent): string => new URL(event.request.url).hostname;

const PAGE_TYPES: ReadonlySet<string> = new Set(["text/html"]);
const DATA_TYPES: ReadonlySet<string> = new Set(["application/json", "text/sveltekit-data"]);

const contentType = (response: Response): string =>
  (response.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";

const NO_STORE = { kind: "headers", headers: { "cache-control": NO_STORE_CONTROL } } as const;

const endpointPlan = (policy: EndpointPolicy, event: EdgeCacheEvent, response: Response): Plan => {
  if ("image" in policy || "never" in policy) return { kind: "keep" };
  const shareable = (response.headers.get("cache-control") ?? "").startsWith("public");
  const cacheable =
    shareable &&
    (response.status === 200 || response.status === 204) &&
    event.locals.edgeCache !== "skip" &&
    !response.headers.has("set-cookie");
  if (cacheable) return { kind: "headers", headers: edgeCacheHeaders(policy.tier, hostOf(event)) };
  return response.headers.has("cache-control") && !shareable ? { kind: "keep" } : NO_STORE;
};

const pagePlan = (routeId: string | null, event: EdgeCacheEvent, response: Response): Plan => {
  const tier = routeId === null ? undefined : pageTiers[routeId];
  const clean =
    !response.headers.has("set-cookie") &&
    event.locals.edgeCache !== "skip" &&
    !new URL(event.request.url).searchParams.has(FRESH_PARAM);
  if (event.isDataRequest) {
    // SvelteKit sends every data answer as `private, no-store`; a complete one may be kept.
    const kept =
      tier !== undefined &&
      clean &&
      event.request.method === "GET" &&
      response.status === 200 &&
      response.body !== null &&
      DATA_TYPES.has(contentType(response));
    return kept ? { kind: "hold", tier, data: true } : { kind: "keep" };
  }
  if (response.headers.has("cache-control")) return { kind: "keep" };
  if (tier !== undefined && clean && response.status === 200) {
    if (!PAGE_TYPES.has(contentType(response))) return NO_STORE;
    return event.request.method === "GET" && response.body !== null
      ? { kind: "hold", tier, data: false }
      : { kind: "headers", headers: edgeCacheHeaders(tier, hostOf(event)) };
  }
  const redirect = response.status === 301 || response.status === 308;
  if (routeId !== null && redirectPageRoutes.includes(routeId) && redirect && clean) {
    return { kind: "headers", headers: edgeCacheHeaders("catalogue", hostOf(event)) };
  }
  return NO_STORE;
};

/** What `applyEdgeCache` does with a response. Exported for tests. */
export const edgeCachePlan = (event: EdgeCacheEvent, response: Response): Plan => {
  if (!isEdgeCacheEnabled() || !isRead(event.request)) return { kind: "keep" };
  const routeId = event.route.id;
  const policy = routeId === null ? undefined : endpointPolicies[routeId];
  if (policy !== undefined) return endpointPlan(policy, event, response);
  return pagePlan(routeId, event, response);
};

/**
 * Sets headers on a response. A response with immutable headers (such as `Response.redirect`)
 * is copied without buffering its body so the headers can still be set.
 */
export const withHeaders = (
  response: Response,
  headers: Readonly<Record<string, string>>
): Response => {
  const set = (target: Response): Response => {
    for (const [name, value] of Object.entries(headers)) target.headers.set(name, value);
    return target;
  };
  try {
    return set(response);
  } catch {
    return set(new Response(response.body, response));
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * A node a kept data answer may carry: `data`, `null` (a level without a server load), or `skip`
 * for the root layout only. SvelteKit strips `x-sveltekit-invalidated` before `handle`, so the
 * origin cannot check which nodes a request asked for; every client holds the root layout's
 * data, but a skipped page node served to another request would render it without data.
 */
const isCompleteNode = (node: unknown, index: number): boolean =>
  node === null ||
  (isRecord(node) && (node.type === "data" || (node.type === "skip" && index === 0)));

/**
 * True for a `__data.json` body that may be kept: the `{"type":"data","nodes":[…]}` document
 * with every node complete, then exactly one resolved `chunk` line for each streamed promise. A
 * redirect, an error node, a rejected or missing promise or anything unparsable is not.
 */
export const isCompleteDataPayload = (text: string): boolean => {
  const [head = "", ...lines] = text.split("\n").filter((line) => line.length > 0);
  try {
    const document: unknown = JSON.parse(head);
    if (!isRecord(document) || document.type !== "data" || !Array.isArray(document.nodes)) {
      return false;
    }
    if (!document.nodes.every((node, index) => isCompleteNode(node, index))) return false;
    const ids = lines.map((line): unknown => {
      const chunk: unknown = JSON.parse(line);
      return isRecord(chunk) && chunk.type === "chunk" && "data" in chunk && !("error" in chunk)
        ? chunk.id
        : null;
    });
    // devalue writes each promise as `["Promise",n]`; a string never contains it unescaped.
    const promises = text.split('["Promise",').length - 1;
    const isChunkId = (id: unknown): boolean =>
      Number.isInteger(id) && Number(id) >= 1 && Number(id) <= promises;
    return ids.length === promises && ids.every(isChunkId) && new Set(ids).size === ids.length;
  } catch {
    return false;
  }
};

const TIMED_OUT = Symbol("timed out");

/** A body read to its end (`rest: null`), or the bytes read so far and the whole body. */
type Held = { bytes: Uint8Array[]; rest: ReadableStream<Uint8Array> | null };

const resume = (
  bytes: readonly Uint8Array[],
  reader: ReadableStreamDefaultReader<Uint8Array>,
  pending: Promise<ReadableStreamReadResult<Uint8Array>> | null
): ReadableStream<Uint8Array> => {
  let next = pending;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of bytes) controller.enqueue(chunk);
    },
    async pull(controller) {
      const result = await (next ?? reader.read());
      next = null;
      if (result.done) controller.close();
      else controller.enqueue(result.value);
    },
    cancel: (reason) => reader.cancel(reason)
  });
};

/**
 * Reads a body until it ends, passes `maxBytes`, or `budgetMs` runs out. When it stops early the
 * bytes already read stay in front of the rest of the stream, so nothing is lost.
 */
const hold = async (
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  budgetMs: number
): Promise<Held> => {
  const reader = body.getReader();
  const bytes: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), budgetMs);
  });
  try {
    for (;;) {
      const pending = reader.read();
      const result = await Promise.race([pending, timeout]).catch(
        (): typeof TIMED_OUT => TIMED_OUT
      );
      if (result === TIMED_OUT) return { bytes, rest: resume(bytes, reader, pending) };
      if (result.done) return { bytes, rest: null };
      bytes.push(result.value);
      size += result.value.byteLength;
      if (size > maxBytes) return { bytes, rest: resume(bytes, reader, null) };
    }
  } finally {
    clearTimeout(timer);
  }
};

const concat = (chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

/**
 * Adds the edge headers when `PAGE_CACHE` is on; off, the response is unchanged.
 *
 * - An endpoint in `endpointPolicies` with a tier: its `public` 200 or 204 answer gets the
 *   tier's headers; an answer a fallback marked (`skipEdgeCache`), or one without a header of its
 *   own, gets `private, no-store`.
 * - A page in `pageTiers`: its 200 HTML, and the 200 `__data.json` of a layer or a client
 *   navigation, are read to their end first (within `EDGE_HOLD_MS` of the request's start and
 *   `EDGE_HOLD_MAX_BYTES`), because the edge serves that answer to everyone: they get the tier's
 *   headers when nothing marked the request meanwhile and, for data, `isCompleteDataPayload`
 *   holds. A slower or larger answer streams on as before, uncached.
 * - A legacy redirect (`redirectPageRoutes`): its permanent redirect gets the catalogue headers.
 * - Anything else without a `cache-control` of its own gets `private, no-store`, so a host-wide
 *   Cloudflare rule never keeps it with a default lifetime.
 */
export const applyEdgeCache = async (
  event: EdgeCacheEvent,
  response: Response,
  startedAt: number
): Promise<Response> => {
  const plan = edgeCachePlan(event, response);
  if (plan.kind === "keep") return response;
  if (plan.kind === "headers") return withHeaders(response, plan.headers);
  const budget = Math.max(0, EDGE_HOLD_MS - (Date.now() - startedAt));
  const init = { status: response.status, statusText: response.statusText };
  const uncached = (body: BodyInit): Response =>
    plan.data
      ? new Response(body, { ...init, headers: response.headers })
      : withHeaders(new Response(body, { ...init, headers: response.headers }), {
          "cache-control": NO_STORE_CONTROL
        });
  if (budget === 0) return uncached(response.body!);
  const { bytes, rest } = await hold(response.body!, EDGE_HOLD_MAX_BYTES, budget);
  if (rest !== null) return uncached(rest);
  const body = concat(bytes);
  // A fallback may have marked the request while the body streamed.
  const skipped = (event.locals.edgeCache as string | undefined) === "skip";
  const complete = !plan.data || isCompleteDataPayload(new TextDecoder().decode(body));
  if (skipped || !complete) return uncached(body);
  return withHeaders(
    new Response(body, { ...init, headers: response.headers }),
    edgeCacheHeaders(plan.tier, hostOf(event))
  );
};
