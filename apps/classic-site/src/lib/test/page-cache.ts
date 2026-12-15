// For tests of the classic loads' cache marking: `$app/env/private` with `PAGE_CACHE` a test can
// turn on, and the headers `handle` gives a page's HTML once its load has run.
import { getPageCacheHeaders } from "#content/lib/server/page-cache.js";
import { toRebornCacheEvent } from "#classic/server/request.js";

export { documentLocals, setPageCache } from "#content/lib/test/page-cache-env.js";

/**
 * The cache headers of a successful HTML render of the classic route `routeId` after its load
 * ran with `locals`: the route tier's edge headers, or `private, no-store` when the load marked
 * the page.
 */
export const pageHtmlCacheHeaders = (
  routeId: string,
  locals: App.Locals
): Record<string, string> | null =>
  getPageCacheHeaders(
    toRebornCacheEvent({
      request: new Request("http://localhost/"),
      route: { id: routeId },
      locals,
      isDataRequest: false
    }),
    new Response("", { headers: { "content-type": "text/html" } })
  );

/** `private, no-store`: the headers of a page the edge must not keep. */
export const NOT_CACHED = { "cache-control": "private, no-store" };
