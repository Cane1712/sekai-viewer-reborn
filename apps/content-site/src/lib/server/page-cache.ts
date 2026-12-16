import { PAGE_CACHE } from "$app/env/private";
import { supportedRegions } from "#lib/domain/regions.js";
import { isSEOCrawler } from "#lib/seo/discord-embed.js";

/**
 * Edge caching (`PAGE_CACHE`) of page HTML, of the `__data.json` of client navigations, and of
 * the site's own GET data endpoints. Every visitor gets the same answer for a URL, so Cloudflare
 * may keep it; the browser applies personal settings after load. See
 * `docs/viewer-implementation/streaming-data-patterns.md`.
 */

export type PageCacheTier = "live" | "catalogue";

/**
 * `Cloudflare-CDN-Cache-Control` by cache profile: how long the edge serves a response fresh,
 * then how long it may serve it stale while it revalidates. Cloudflare reads only this header
 * for its own cache; `s-maxage` is not used because it turns `stale-while-revalidate` off.
 */
export const EDGE_CACHE_CONTROL: Readonly<Record<PageCacheTier | "notices", string>> = {
  live: "max-age=60, stale-while-revalidate=3600",
  catalogue: "max-age=300, stale-while-revalidate=604800",
  notices: "max-age=60, stale-while-revalidate=300"
};

export const CDN_CACHE_CONTROL_HEADER = "cloudflare-cdn-cache-control";

/** `cache-control` of an edge-cached response: browsers revalidate every time. */
export const EDGE_CACHED_BROWSER_CONTROL = "public, max-age=0";

/** `cache-control` of a response nobody may keep. */
export const NO_STORE_CONTROL = "private, no-store";

/**
 * `Cloudflare-CDN-Cache-Control` of a composed image (`/img/…`): its URL names its inputs and
 * its composition version, so the edge keeps it for 30 days and may serve it stale for a year
 * while it revalidates.
 */
export const IMAGE_EDGE_CACHE_CONTROL = "max-age=2592000, stale-while-revalidate=31536000";

/** `cache-control` of a composed image: the versioned URL never changes its look. */
export const IMAGE_BROWSER_CACHE_CONTROL = "public, max-age=31536000, immutable";

/**
 * `cache-control`, and with `PAGE_CACHE` on `Cloudflare-CDN-Cache-Control`, of a composed image
 * drawn without an optional layer (an honor's medal or Live MASTER scroll missing from its
 * bucket): right for now, but it changes once the layer appears, so it is kept five minutes.
 */
export const IMAGE_PARTIAL_BROWSER_CACHE_CONTROL = "public, max-age=300";
export const IMAGE_PARTIAL_EDGE_CACHE_CONTROL = "max-age=300";

/**
 * The `Cache-Tag` of every page, `__data.json` and endpoint answer the edge may keep, so a deploy
 * can purge them by tag and leave the composed images (`/img/…`, untagged) cached: their URLs
 * are versioned and never need a purge.
 */
export const PAGE_CACHE_TAG = "site-pages";

/** The headers of a response the edge may keep under `profile`, tagged `PAGE_CACHE_TAG`. */
export const getEdgeCacheHeaders = (
  profile: keyof typeof EDGE_CACHE_CONTROL
): Record<string, string> => ({
  "cache-control": EDGE_CACHED_BROWSER_CONTROL,
  [CDN_CACHE_CONTROL_HEADER]: EDGE_CACHE_CONTROL[profile],
  "cache-tag": PAGE_CACHE_TAG
});

/**
 * The tier of every page route. "live" pages show current events, gachas, shows and news;
 * "catalogue" pages change with master-data updates only. A route missing here is never cached;
 * `page-cache.test.ts` fails when a page route is left out.
 */
export const pageCacheTiers: Readonly<Record<string, PageCacheTier>> = {
  "/": "live",
  "/events/[region]": "live",
  "/event/[region]/[id]": "live",
  "/gachas/[region]": "live",
  "/gacha/[region]/[id]": "live",
  "/virtual-lives/[region]": "live",
  "/virtual-live/[region]/[id]": "live",
  "/news/[region]": "live",
  "/card/[region]/[id]": "catalogue",
  "/cards/[region]": "catalogue",
  "/character/[region]/[id]": "catalogue",
  "/characters/[region]": "catalogue",
  "/comics/[region]": "catalogue",
  "/costume/[region]/[id]": "catalogue",
  "/costumes/[region]": "catalogue",
  "/honors/[region]": "catalogue",
  "/missions/[region]": "catalogue",
  "/music/[region]/[id]": "catalogue",
  "/musics/[region]": "catalogue",
  "/mysekai/fixture/[region]/[id]": "catalogue",
  "/mysekai/fixtures/[region]": "catalogue",
  "/mysekai/material/[region]/[id]": "catalogue",
  "/mysekai/materials/[region]": "catalogue",
  "/mysekai/photo-frames/[region]": "catalogue",
  "/mysekai/shop/[region]": "catalogue",
  "/mysekai/soundtracks/[region]": "catalogue",
  "/stamps/[region]": "catalogue",
  "/support": "catalogue",
  "/unit/[region]/[unit]": "catalogue",
  "/updates": "catalogue"
};

/**
 * Page routes that answer every request with a redirect, so they have no tier and are never
 * cached (they get `private, no-store`). `page-cache.test.ts` checks every page route is in
 * exactly one of the two lists.
 */
export const redirectOnlyPageRoutes: readonly string[] = ["/events/[region]/list"];

/**
 * An endpoint the edge may keep under a cache profile, or one it never keeps, and why. A paged
 * endpoint names its `list` fields: an answer whose lists are all empty is kept only for the
 * first page (a filter that matches nothing), never for a page past the last one, and never at
 * all with `emptyIsMissing` (an id that does not exist). `ownHeader` says why a never-cached
 * endpoint sends a `cache-control` of its own.
 */
export type EndpointCachePolicy =
  | {
      tier: keyof typeof EDGE_CACHE_CONTROL;
      list?: readonly string[];
      emptyIsMissing?: true;
    }
  | { never: string; ownHeader?: string }
  /** An image endpoint whose 200 and 304 answers carry `getImageCacheHeaders`. */
  | { image: true };

const ITEMS = ["items"] as const;
const DOWNLOAD_HEADER = "no-store: the file is built for one request";

/**
 * The cache policy of every `+server.ts` route. A cacheable endpoint answers through
 * `jsonForEdge`, which sends its tier's edge headers only for a successful, complete answer;
 * every error and degraded answer is `private, no-store`. A route missing here is never cached;
 * `page-cache.test.ts` fails when an endpoint is left out.
 */
export const endpointCachePolicies: Readonly<Record<string, EndpointCachePolicy>> = {
  "/api/notifications": { tier: "notices" },
  "/events/[region]/data": { tier: "live", list: ITEMS },
  "/gachas/[region]/data": { tier: "live", list: ITEMS },
  "/virtual-lives/[region]/data": { tier: "live", list: ITEMS },
  "/event/[region]/[id]/rewards": { tier: "live" },
  "/api/gacha/[region]/[id]/probabilities": { tier: "live" },
  // The timeline of one setlist never changes, and an edge miss can take 30 s upstream.
  "/virtual-live/[region]/[id]/timeline/[setlistId]": { tier: "catalogue" },
  "/cards/[region]/data": { tier: "catalogue", list: ITEMS },
  "/costumes/[region]/data": { tier: "catalogue", list: ITEMS },
  "/honors/[region]/data": { tier: "catalogue", list: ["items", "bondsItems"] },
  "/honors/[region]/preview/[kind]/[id]": { tier: "catalogue" },
  "/missions/[region]/data": { tier: "catalogue", list: ITEMS },
  "/missions/[region]/characters": { tier: "catalogue" },
  // Every parameter group has levels, so an empty answer names a group that does not exist.
  "/missions/[region]/parameter-groups/[id]/levels": {
    tier: "catalogue",
    list: ITEMS,
    emptyIsMissing: true
  },
  "/musics/[region]/data": { tier: "catalogue", list: ITEMS },
  "/musics/[region]/metadata": { tier: "catalogue" },
  "/mysekai/fixtures/[region]/data": { tier: "catalogue", list: ITEMS },
  "/mysekai/soundtracks/[region]/data": { tier: "catalogue", list: ITEMS },
  "/stamps/[region]/data": { tier: "catalogue", list: ITEMS },
  "/unit/[region]/[unit]/songs": { tier: "catalogue" },
  "/api/gacha/[region]/[id]/pull": { never: "POST: a random draw for each request" },
  "/event/[region]/[id]/bgm": {
    never: "download built for each request",
    ownHeader: DOWNLOAD_HEADER
  },
  "/event/[region]/[id]/bgm/progress": {
    never: "progress of one visitor's download",
    ownHeader: "no-store: the progress changes with every poll"
  },
  "/music/[region]/[id]/download": {
    never: "download built for each request",
    ownHeader: DOWNLOAD_HEADER
  },
  "/music/[region]/[id]/download/progress": {
    never: "progress of one visitor's download",
    ownHeader: "no-store: the progress changes with every poll"
  },
  "/mysekai/soundtracks/[region]/[id]/download": {
    never: "download built for each request",
    ownHeader: DOWNLOAD_HEADER
  },
  "/musics/[region]/[id]": { never: "legacy redirect" },
  "/musics/[region]/[id]/download": { never: "legacy redirect" },
  "/musics/[region]/[id]/download/progress": { never: "legacy redirect" },
  "/events/[region]/list/data": { never: "legacy redirect" },
  "/healthz": {
    never: "container probe",
    ownHeader: "no-store: a probe must reach the pod"
  },
  "/img/[...path]": { image: true }
};

/**
 * How long a load waits for its streamed data on a request the edge may cache. The edge serves
 * that HTML to everyone afterwards and revalidates it in the background, so a complete first
 * render matters more than a fast skeleton; the tighter first-screen budgets of the card detail
 * and the home stage extras wait up to this too (`getFirstScreenBudgetMs`).
 */
export const PAGE_CACHE_HOLD_MS = 3000;

export const isPageCacheEnabled = (): boolean => PAGE_CACHE === "true";

/**
 * The cache headers of a composed image's 200 and 304 answers: browsers keep it for a year
 * (`IMAGE_BROWSER_CACHE_CONTROL`), and with `PAGE_CACHE` on the edge keeps it under
 * `IMAGE_EDGE_CACHE_CONTROL`. Every other answer of the endpoint is `private, no-store`.
 */
export const getImageCacheHeaders = (): Record<string, string> =>
  isPageCacheEnabled()
    ? {
        "cache-control": IMAGE_BROWSER_CACHE_CONTROL,
        [CDN_CACHE_CONTROL_HEADER]: IMAGE_EDGE_CACHE_CONTROL
      }
    : { "cache-control": IMAGE_BROWSER_CACHE_CONTROL };

/**
 * The cache headers of a composed image's 200 and 304 answers when it left an optional layer
 * out: the `IMAGE_PARTIAL_*` short lifetimes in place of `getImageCacheHeaders`'s year.
 */
export const getPartialImageCacheHeaders = (): Record<string, string> =>
  isPageCacheEnabled()
    ? {
        "cache-control": IMAGE_PARTIAL_BROWSER_CACHE_CONTROL,
        [CDN_CACHE_CONTROL_HEADER]: IMAGE_PARTIAL_EDGE_CACHE_CONTROL
      }
    : { "cache-control": IMAGE_PARTIAL_BROWSER_CACHE_CONTROL };

/** The parts of a request that decide whether its response may be cached at all. */
export type PageCacheEligibilityEvent = {
  request: Request;
  route: { id: string | null };
  isDataRequest: boolean;
};

const isClassifiedPageRoute = (routeId: string | null): routeId is string =>
  routeId !== null && Object.hasOwn(pageCacheTiers, routeId);

/**
 * True for a request whose response the edge may keep: page caching is on, it is a GET or HEAD,
 * a `__data.json` request only of a page route in `pageCacheTiers`, and not from a link-preview
 * crawler. `handle` stores it in `locals.pageCacheEligible`; only such a request is held or
 * marked, so crawler renders and unclassified routes stream exactly as without caching.
 */
export const isPageCacheEligible = ({ request, route, isDataRequest }: PageCacheEligibilityEvent) =>
  isPageCacheEnabled() &&
  (request.method === "GET" || request.method === "HEAD") &&
  (!isDataRequest || isClassifiedPageRoute(route.id)) &&
  !isSEOCrawler(request.headers.get("user-agent"));

/** `PAGE_CACHE_HOLD_MS` for a request the edge may cache, otherwise the load's own `budgetMs`. */
export const getFirstScreenBudgetMs = (locals: App.Locals, budgetMs: number): number =>
  locals.pageCacheEligible === true ? PAGE_CACHE_HOLD_MS : budgetMs;

/** Marks this request's page response as not cacheable; on an ineligible request it does nothing. */
export const skipPageCache = (locals: App.Locals): void => {
  if (locals.pageCacheEligible === true) locals.pageCache = "skip";
};

/**
 * The fallback a load renders for a failed upstream request (an empty list, `null`, a default),
 * returned after marking the response not cacheable: the page renders as before, but the
 * failure is never kept at the edge.
 */
export const failedLoadFallback = <T>(locals: App.Locals, fallback: T): T => {
  skipPageCache(locals);
  return fallback;
};

/**
 * For a list that is never empty when its request succeeds, such as the unit profiles every
 * region has (`fetchUnitProfiles` answers an upstream error with `[]`): marks an empty one as a
 * failed load and passes the list on unchanged.
 */
export const failedWhenEmpty =
  (locals: App.Locals) =>
  <T extends readonly unknown[]>(items: T): T =>
    items.length === 0 ? failedLoadFallback(locals, items) : items;

/**
 * True for a streamed load result that shows a failure or a missing item instead of content:
 * `null` (a request that resolved to nothing), `loadFailed`, an `error` message key, or the
 * `error` or `notFound` status.
 */
export const isDegradedLoadValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return true;
  if (typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    record.loadFailed === true ||
    typeof record.error === "string" ||
    record.status === "error" ||
    record.status === "notFound"
  );
};

/**
 * The one rule for not-found renders, which are never cached: a 200 page that shows "not found"
 * for an id or slug, because the item is new, removed, or the upstream answered wrongly. A
 * payload is a not-found render when `isDegradedLoadValue` holds or its item, `payload[key]`,
 * is `null`.
 */
export const isNotFoundRender = (payload: unknown, key: string): boolean =>
  isDegradedLoadValue(payload) || (payload as Record<string, unknown>)[key] === null;

const TIMED_OUT = Symbol("timed out");

/**
 * On a request the edge may cache (`locals.pageCacheEligible`), waits up to `budgetMs` for the
 * promises a load streams, and marks the response not cacheable when one is still pending,
 * rejects, or `isDegraded` holds for the results: its HTML would show a skeleton or an error
 * state. On any other request it returns at once and the load streams exactly as before. The
 * promises are returned unchanged either way.
 */
export const holdForPageCache = async <const T extends readonly unknown[]>(
  locals: App.Locals,
  promises: T,
  isDegraded: (values: { -readonly [K in keyof T]: Awaited<T[K]> }) => boolean = (values) =>
    values.some(isDegradedLoadValue),
  budgetMs: number = PAGE_CACHE_HOLD_MS
): Promise<void> => {
  if (locals.pageCacheEligible !== true) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), budgetMs);
  });
  try {
    const values = await Promise.race([Promise.all(promises), timeout]);
    if (values === TIMED_OUT || isDegraded(values)) skipPageCache(locals);
  } catch {
    skipPageCache(locals);
  } finally {
    clearTimeout(timer);
  }
};

/** The parts of a request event that decide its cache headers. */
export type PageCacheEvent = {
  request: Request;
  route: { id: string | null };
  locals: App.Locals;
  isDataRequest: boolean;
};

const isCacheablePage = (event: PageCacheEvent, response: Response): boolean =>
  response.status === 200 &&
  !response.headers.has("set-cookie") &&
  !event.isDataRequest &&
  (response.headers.get("content-type") ?? "").startsWith("text/html") &&
  isClassifiedPageRoute(event.route.id) &&
  event.locals.pageCache !== "skip" &&
  !isSEOCrawler(event.request.headers.get("user-agent"));

/**
 * The cache headers for a response, or `null` to leave it as it is. Only a GET or HEAD without a
 * `cache-control` of its own gets any: the edge headers of its route's tier when it is the
 * successful HTML of a classified page route, rendered for a browser and not marked by
 * `skipPageCache`; `private, no-store` otherwise (endpoints without a header, errors, redirects,
 * unclassified routes), so a host-wide Cloudflare cache rule never keeps them with a default
 * TTL. `__data.json` responses keep SvelteKit's `private, no-store` here; `applyDataCache`
 * decides those.
 */
export const getPageCacheHeaders = (
  event: PageCacheEvent,
  response: Response
): Record<string, string> | null => {
  const { method } = event.request;
  if ((method !== "GET" && method !== "HEAD") || response.headers.has("cache-control")) {
    return null;
  }
  return isCacheablePage(event, response)
    ? getEdgeCacheHeaders(pageCacheTiers[event.route.id!]!)
    : { "cache-control": NO_STORE_CONTROL };
};

/**
 * Sets headers on a response. A response with immutable headers (such as `Response.redirect` or
 * a proxied `fetch`) is copied without buffering its body so the headers can still be set.
 */
export const withResponseHeaders = (
  response: Response,
  headers: Readonly<Record<string, string>>
): Response => {
  const set = (target: Response) => {
    for (const [name, value] of Object.entries(headers)) target.headers.set(name, value);
    return target;
  };
  try {
    return set(response);
  } catch {
    return set(new Response(response.body, response));
  }
};

/** Adds the cache headers when `PAGE_CACHE` is on; off, the response is unchanged. */
export const applyPageCache = (event: PageCacheEvent, response: Response): Response => {
  if (!isPageCacheEnabled()) return response;
  const headers = getPageCacheHeaders(event, response);
  return headers === null ? response : withResponseHeaders(response, headers);
};

/** The largest `__data.json` body `applyDataCache` buffers; a larger one streams on uncached. */
export const DATA_CACHE_MAX_BYTES = 2 * 1024 * 1024;

/** SvelteKit's data content types: one JSON document, or one followed by streamed chunks. */
const DATA_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "application/json",
  "text/sveltekit-data"
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * A node a cached answer may carry: `data`, `null` (a level without a server load), or `skip`
 * for the root layout only. SvelteKit strips `x-sveltekit-invalidated` before `handle`, so the
 * origin cannot check which nodes a request asked for; every client already holds the root
 * layout's data, but a skipped page or nested layout served to another request would render it
 * without data.
 */
const isCompleteNode = (node: unknown, index: number): boolean =>
  node === null ||
  (isRecord(node) && (node.type === "data" || (node.type === "skip" && index === 0)));

/**
 * True for the text of a `__data.json` body that may be kept: its first line is the
 * `{"type":"data","nodes":[…]}` document with every node complete (`isCompleteNode`), and every
 * later line is the `{"type":"chunk","id":n,"data":…}` of a
 * streamed promise that resolved, exactly one for each promise the payload references. A
 * redirect, an error node, a rejected promise (an `error` chunk), a promise without its chunk
 * or anything unparsable is not.
 */
export const isCompleteDataPayload = (text: string): boolean => {
  const [head = "", ...lines] = text.split("\n").filter((line) => line.length > 0);
  try {
    const document: unknown = JSON.parse(head);
    if (!isRecord(document) || document.type !== "data") return false;
    if (
      !Array.isArray(document.nodes) ||
      !document.nodes.every((node, index) => isCompleteNode(node, index))
    )
      return false;
    const ids = lines.map((line): unknown => {
      const chunk: unknown = JSON.parse(line);
      return isRecord(chunk) && chunk.type === "chunk" && "data" in chunk && !("error" in chunk)
        ? chunk.id
        : null;
    });
    // devalue writes each promise as the `["Promise",n]` reference; a string never contains it
    // unescaped. Every promise needs its chunk, so none is still pending.
    const promises = text.split('["Promise",').length - 1;
    const isChunkId = (id: unknown) =>
      Number.isInteger(id) && Number(id) >= 1 && Number(id) <= promises;
    return ids.length === promises && ids.every(isChunkId) && new Set(ids).size === ids.length;
  } catch {
    return false;
  }
};

/** A body read to its end (`stream: null`), or the bytes read so far and the whole body. */
type BufferedBody = {
  bytes: Uint8Array[];
  /** For a read that stopped early: the bytes read so far followed by the rest of the stream. */
  stream: ReadableStream<Uint8Array> | null;
};

const resumeBody = (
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
 * Reads a body until it ends, it exceeds `maxBytes`, or `budgetMs` passes. When it stops early
 * the bytes already read stay in front of the rest of the stream, so nothing is lost.
 */
const bufferBody = async (
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  budgetMs: number
): Promise<BufferedBody> => {
  const reader = body.getReader();
  const bytes: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), budgetMs);
  });
  const stop = (pending: Promise<ReadableStreamReadResult<Uint8Array>> | null): BufferedBody => ({
    bytes,
    stream: resumeBody(bytes, reader, pending)
  });
  try {
    for (;;) {
      const pending = reader.read();
      const result = await Promise.race([pending, timeout]).catch(
        (): typeof TIMED_OUT => TIMED_OUT
      );
      // On a timeout or a read error the pending read is handed on, so the rest streams as before.
      if (result === TIMED_OUT) return stop(pending);
      if (result.done) return { bytes, stream: null };
      bytes.push(result.value);
      size += result.value.byteLength;
      if (size > maxBytes) return stop(null);
    }
  } finally {
    clearTimeout(timer);
  }
};

const concatBytes = (chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

const isDataCacheCandidate = (event: PageCacheEvent, response: Response): boolean =>
  isPageCacheEnabled() &&
  event.isDataRequest &&
  event.request.method === "GET" &&
  event.locals.pageCacheEligible === true &&
  event.locals.pageCache !== "skip" &&
  isClassifiedPageRoute(event.route.id) &&
  response.status === 200 &&
  response.body !== null &&
  response.headers.get("cache-control") === NO_STORE_CONTROL &&
  !response.headers.has("set-cookie") &&
  DATA_CONTENT_TYPES.has((response.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "");

/**
 * What is left of the request's one `PAGE_CACHE_HOLD_MS` budget, counted from
 * `locals.requestStartedAt` (set by `handle`); 0 when it is spent or was never started.
 */
const getHoldMsLeft = (locals: App.Locals): number =>
  locals.requestStartedAt === undefined
    ? 0
    : Math.max(0, PAGE_CACHE_HOLD_MS - (Date.now() - locals.requestStartedAt));

/**
 * Lets the edge keep the `__data.json` of a client navigation when `PAGE_CACHE` is on: for an
 * eligible GET of a classified page route that no load marked, it reads the whole 200 body (up
 * to `DATA_CACHE_MAX_BYTES`, within what is left of the request's hold budget) and replaces
 * SvelteKit's `private, no-store` with the route tier's edge headers only when no load marked
 * the page meanwhile and `isCompleteDataPayload` holds. The body bytes, status and other
 * headers are kept as they are; any other response, or one whose budget is spent, is returned
 * unchanged.
 */
export const applyDataCache = async (
  event: PageCacheEvent,
  response: Response
): Promise<Response> => {
  const budgetMs = getHoldMsLeft(event.locals);
  if (budgetMs === 0 || !isDataCacheCandidate(event, response)) return response;
  const { bytes, stream } = await bufferBody(response.body!, DATA_CACHE_MAX_BYTES, budgetMs);
  const init = {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  };
  if (stream !== null) return new Response(stream, init);
  const body = concatBytes(bytes);
  // A failure callback may have fired while the body streamed.
  const skipped = (event.locals.pageCache as string | undefined) === "skip";
  if (skipped || !isCompleteDataPayload(new TextDecoder().decode(body))) {
    return new Response(body, init);
  }
  const tier = pageCacheTiers[event.route.id!]!;
  return withResponseHeaders(new Response(body, init), getEdgeCacheHeaders(tier));
};

/** The parts of an endpoint's request event that decide its cache headers. */
export type EndpointCacheEvent = {
  route: { id: string | null };
  params: Partial<Record<string, string>>;
  url: URL;
  locals: App.Locals;
};

const getCacheablePolicy = (routeId: string | null) => {
  if (routeId === null || !Object.hasOwn(endpointCachePolicies, routeId)) return null;
  const policy = endpointCachePolicies[routeId]!;
  return "tier" in policy ? policy : null;
};

const isSupportedRegionParam = (region: string | undefined): boolean =>
  region === undefined || (supportedRegions as readonly string[]).includes(region);

/** The requested page: 1 without `page`, null for a value the endpoints would rewrite. */
const getRequestedPage = (url: URL): number | null => {
  const values = url.searchParams.getAll("page");
  if (values.length === 0) return 1;
  return values.length === 1 && /^[1-9]\d{0,8}$/.test(values[0]!) ? Number(values[0]) : null;
};

const isEmptyList = (body: unknown, list: readonly string[]): boolean =>
  isRecord(body) && list.every((key) => Array.isArray(body[key]) && body[key].length === 0);

/**
 * The cache headers of an endpoint's successful answer `body`. Off, `offHeaders`: the
 * endpoint's headers without edge caching. On, the edge headers of its tier in
 * `endpointCachePolicies` when the request is eligible (`locals.pageCacheEligible`), nothing
 * marked the answer degraded (`skipPageCache`, `failedLoadFallback`), its `[region]`, if any, is
 * a supported region as written, a `page` parameter is a canonical number, and a paged answer
 * is not empty past the first page (or at all, with `emptyIsMissing`); `private, no-store`
 * otherwise, so values the endpoint would rewrite or pages past the end add no cache entries.
 */
export const getEndpointCacheHeaders = (
  event: EndpointCacheEvent,
  body: unknown,
  offHeaders: Readonly<Record<string, string>> = {}
): Record<string, string> => {
  if (!isPageCacheEnabled()) return { ...offHeaders };
  const policy = getCacheablePolicy(event.route.id);
  const page = getRequestedPage(event.url);
  const emptyPage =
    policy?.list !== undefined &&
    isEmptyList(body, policy.list) &&
    (page !== 1 || policy.emptyIsMissing === true);
  const cacheable =
    policy !== null &&
    event.locals.pageCacheEligible === true &&
    event.locals.pageCache !== "skip" &&
    isSupportedRegionParam(event.params.region) &&
    page !== null &&
    !emptyPage;
  return cacheable ? getEdgeCacheHeaders(policy.tier) : { "cache-control": NO_STORE_CONTROL };
};

/**
 * The JSON answer of an endpoint in `endpointCachePolicies`, with `headers` and the cache
 * headers of `getEndpointCacheHeaders`. Endpoints use it for their successful answers only;
 * errors keep their own responses, which `handle` marks `private, no-store`.
 */
export const jsonForEdge = (
  event: EndpointCacheEvent,
  body: unknown,
  {
    headers = {},
    offHeaders = {}
  }: {
    headers?: Readonly<Record<string, string>>;
    offHeaders?: Readonly<Record<string, string>>;
  } = {}
): Response =>
  Response.json(body, {
    headers: { ...headers, ...getEndpointCacheHeaders(event, body, offHeaders) }
  });
