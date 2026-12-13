import { ROBOTS_NOINDEX } from "$app/env/private";
import type { Handle } from "@sveltejs/kit/hooks";
import { createI18nHeadScriptTransform } from "#lib/i18n/head-script.js";
import { readRequestPreferredRegion } from "#lib/i18n/region.js";
import {
  applyDataCache,
  applyPageCache,
  isPageCacheEligible,
  withResponseHeaders
} from "#lib/server/page-cache.js";
import { getRegionListRedirect } from "#lib/server/region-list-redirect.js";

const ROBOTS_NOINDEX_HEADER = "noindex, nofollow";

/** Keeps a non-production host out of search indexes when `ROBOTS_NOINDEX` is "true". */
const applyRobotsNoindex = (response: Response): Response =>
  ROBOTS_NOINDEX === "true"
    ? withResponseHeaders(response, { "x-robots-tag": ROBOTS_NOINDEX_HEADER })
    : response;

export const handle: Handle = async ({ event, resolve }) => {
  const regionListRedirect = getRegionListRedirect(
    event.request.method,
    event.url,
    readRequestPreferredRegion(event.cookies) ?? undefined
  );
  if (regionListRedirect) return applyRobotsNoindex(regionListRedirect);

  event.locals.requestStartedAt = Date.now();
  event.locals.pageCacheEligible = isPageCacheEligible(event);
  // The HTML is the same for every visitor: the browser picks the UI language (see app.html)
  // and applies the other saved settings after load, so the page can be cached at the edge.
  const response = await resolve(event, {
    transformPageChunk: createI18nHeadScriptTransform(event.url.pathname)
  });
  // A client navigation's `__data.json` is cacheable only when its payload proves complete.
  return applyRobotsNoindex(applyPageCache(event, await applyDataCache(event, response)));
};
