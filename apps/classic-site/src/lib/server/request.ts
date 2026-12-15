// Reborn's request helpers (list redirect, page cache) for the classic build, whose paths carry
// the base path and whose route ids carry the `(classic)` group.
import { getRegionListRedirect } from "#content/lib/server/region-list-redirect.js";
import { PAGE_CACHE_HOLD_MS, type PageCacheEvent } from "#content/lib/server/page-cache.js";
import { stripBase, toRebornRouteId, withBase } from "#classic/paths.js";

/**
 * Reborn's list redirect (`/cards` to `/cards/<saved region>`) below the base path: the
 * helper matches and answers root-relative paths.
 */
export const getRegionListRedirectUnderBase = (
  method: string,
  url: URL,
  preferredRegionCookie: string | undefined,
  basePath: string
): Response | null => {
  const pathname = stripBase(url.pathname, basePath);
  if (pathname === url.pathname && basePath !== "") return null;
  const redirect = getRegionListRedirect(
    method,
    new URL(`${pathname}${url.search}`, url),
    preferredRegionCookie
  );
  const location = redirect?.headers.get("location");
  if (!redirect || !location) return redirect;
  return new Response(null, {
    status: redirect.status,
    headers: { ...Object.fromEntries(redirect.headers), location: withBase(location, basePath) }
  });
};

/**
 * The request as Reborn's page-cache helpers see it: its route id without the `(classic)`
 * group, so the tier tables keyed by Reborn's ids apply to the classic page at the same path.
 */
export const toRebornCacheEvent = (event: PageCacheEvent): PageCacheEvent => ({
  request: event.request,
  route: { id: toRebornRouteId(event.route.id) },
  locals: event.locals,
  isDataRequest: event.isDataRequest
});

/**
 * What is left of the request's one `PAGE_CACHE_HOLD_MS` budget, counted from
 * `locals.requestStartedAt`, for a classic load that holds for data it adds after a Reborn load
 * has held for its own: the edge waits once, not once per load. The whole budget when the
 * request was not timed (a test calling the load directly).
 */
export const getPageCacheHoldMsLeft = (locals: App.Locals, now: number = Date.now()): number =>
  locals.requestStartedAt === undefined
    ? PAGE_CACHE_HOLD_MS
    : Math.max(0, PAGE_CACHE_HOLD_MS - (now - locals.requestStartedAt));
