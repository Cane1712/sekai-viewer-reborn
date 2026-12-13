import { PAGE_CACHE } from "$app/env/private";
import { isSEOCrawler } from "#lib/seo/discord-embed.js";

/**
 * Edge caching of page HTML (`PAGE_CACHE`). Every visitor gets the same HTML for a URL, so
 * Cloudflare may keep it; the browser applies personal settings after load. `__data.json`
 * responses are never cached: SvelteKit sends them as `private, no-store`. See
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

/** The headers of a response the edge may keep under `profile`. */
export const getEdgeCacheHeaders = (
  profile: keyof typeof EDGE_CACHE_CONTROL
): Record<string, string> => ({
  "cache-control": EDGE_CACHED_BROWSER_CONTROL,
  [CDN_CACHE_CONTROL_HEADER]: EDGE_CACHE_CONTROL[profile]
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
 * How long a load waits for its streamed data on a request the edge may cache. The edge serves
 * that HTML to everyone afterwards and revalidates it in the background, so a complete first
 * render matters more than a fast skeleton; the tighter first-screen budgets of the card detail
 * and the home stage extras wait up to this too (`getFirstScreenBudgetMs`).
 */
export const PAGE_CACHE_HOLD_MS = 3000;

export const isPageCacheEnabled = (): boolean => PAGE_CACHE === "true";

/** The parts of a request that decide whether its response may be cached at all. */
export type PageCacheEligibilityEvent = {
  request: Request;
  isDataRequest: boolean;
};

/**
 * True for a request whose response the edge may keep: page caching is on, it is a GET or HEAD,
 * not a `__data.json` request (SvelteKit sends those as `private, no-store`), and not from a
 * link-preview crawler. `handle` stores it in `locals.pageCacheEligible`; only such a request is
 * held or marked, so client navigations and crawler renders stream exactly as without caching.
 */
export const isPageCacheEligible = ({ request, isDataRequest }: PageCacheEligibilityEvent) =>
  isPageCacheEnabled() &&
  (request.method === "GET" || request.method === "HEAD") &&
  !isDataRequest &&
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

const isCacheablePage = (event: PageCacheEvent, response: Response): boolean => {
  const routeId = event.route.id;
  return (
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    !event.isDataRequest &&
    (response.headers.get("content-type") ?? "").startsWith("text/html") &&
    routeId !== null &&
    Object.hasOwn(pageCacheTiers, routeId) &&
    event.locals.pageCache !== "skip" &&
    !isSEOCrawler(event.request.headers.get("user-agent"))
  );
};

/**
 * The cache headers for a response, or `null` to leave it as it is. Only a GET or HEAD without a
 * `cache-control` of its own gets any: the edge headers of its route's tier when it is the
 * successful HTML of a classified page route, rendered for a browser and not marked by
 * `skipPageCache`; `private, no-store` otherwise (endpoints, errors, redirects, unclassified
 * routes), so a host-wide Cloudflare cache rule never keeps them with a default TTL.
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
