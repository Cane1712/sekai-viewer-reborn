import { ROBOTS_NOINDEX } from "$app/env/private";
import type { Handle } from "@sveltejs/kit/hooks";
import { createRootHtmlLocaleTransform, varyOnDetectedUiLocale } from "@platform/i18n-runtime";
import { getRequestUiLocale, readRequestPreferredRegion } from "#lib/i18n/region.js";
import { getRegionListRedirect } from "#lib/server/region-list-redirect.js";

const ROBOTS_NOINDEX_HEADER = "noindex, nofollow";

/**
 * Keeps a non-production host out of search indexes when `ROBOTS_NOINDEX` is "true". A response
 * with immutable headers (such as `Response.redirect` or a proxied `fetch`) is copied without
 * buffering its body so the header can still be set.
 */
const applyRobotsNoindex = (response: Response): Response => {
  if (ROBOTS_NOINDEX !== "true") return response;
  try {
    response.headers.set("x-robots-tag", ROBOTS_NOINDEX_HEADER);
    return response;
  } catch {
    const copy = new Response(response.body, response);
    copy.headers.set("x-robots-tag", ROBOTS_NOINDEX_HEADER);
    return copy;
  }
};

export const handle: Handle = async ({ event, resolve }) => {
  const regionListRedirect = getRegionListRedirect(
    event.request.method,
    event.url,
    readRequestPreferredRegion(event.cookies) ?? undefined
  );
  if (regionListRedirect) return applyRobotsNoindex(regionListRedirect);

  const { locale, fromAcceptLanguage } = getRequestUiLocale(event);

  const response = await resolve(event, {
    transformPageChunk: createRootHtmlLocaleTransform(locale)
  });
  return varyOnDetectedUiLocale(applyRobotsNoindex(response), {
    fromAcceptLanguage,
    isDataRequest: event.isDataRequest
  });
};
