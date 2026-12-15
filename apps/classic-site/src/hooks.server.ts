import { ROBOTS_NOINDEX } from "$app/env/private";
import type { Handle } from "@sveltejs/kit/hooks";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { normalizeRegion, readRequestPreferredRegion } from "#content/lib/i18n/region.js";
import {
  applyDataCache,
  applyPageCache,
  isPageCacheEligible,
  withResponseHeaders
} from "#content/lib/server/page-cache.js";
import { createClassicHeadScriptTransform } from "#classic/i18n/head-script.js";
import { base, stripBase } from "#classic/paths.js";
import { legacyRedirectLocation } from "#classic/routing.js";
import { getRegionListRedirectUnderBase, toRebornCacheEvent } from "#classic/server/request.js";

const ROBOTS_NOINDEX_HEADER = "noindex, nofollow";

const applyRobotsNoindex = (response: Response): Response =>
  ROBOTS_NOINDEX === "true"
    ? withResponseHeaders(response, { "x-robots-tag": ROBOTS_NOINDEX_HEADER })
    : response;

/**
 * An address of the original viewer (`/card/12`, `/eventtracker`, `/l2d`) moves to today's page.
 * Where the region comes from the visitor's saved setting, the answer is theirs and is not
 * cached; a move that is the same for everyone is permanent.
 */
const legacyRedirect = (
  method: string,
  url: URL,
  readRegion: () => SupportedRegion
): Response | null => {
  if (method !== "GET" && method !== "HEAD") return null;
  const pathname = stripBase(url.pathname, base);
  if (pathname === url.pathname && base !== "") return null;
  const target = legacyRedirectLocation(pathname, url.search, readRegion, base);
  if (target === null) return null;
  return new Response(null, {
    status: target.personal ? 307 : 308,
    headers: {
      location: target.location,
      ...(target.personal ? { "cache-control": "private, no-store" } : {})
    }
  });
};

export const handle: Handle = async ({ event, resolve }) => {
  const redirect = legacyRedirect(event.request.method, event.url, () =>
    normalizeRegion(readRequestPreferredRegion(event.cookies))
  );
  if (redirect) return applyRobotsNoindex(redirect);

  const regionListRedirect = getRegionListRedirectUnderBase(
    event.request.method,
    event.url,
    readRequestPreferredRegion(event.cookies) ?? undefined,
    base
  );
  if (regionListRedirect) return applyRobotsNoindex(regionListRedirect);

  const cacheEvent = toRebornCacheEvent(event);
  event.locals.requestStartedAt = Date.now();
  event.locals.pageCacheEligible = isPageCacheEligible(cacheEvent);
  // The HTML is the same for every visitor: the inline script picks the language and the layout
  // applies the other saved settings after load, so the edge may cache the page.
  const response = await resolve(event, {
    transformPageChunk: createClassicHeadScriptTransform(stripBase(event.url.pathname, base))
  });
  return applyRobotsNoindex(applyPageCache(cacheEvent, await applyDataCache(cacheEvent, response)));
};
