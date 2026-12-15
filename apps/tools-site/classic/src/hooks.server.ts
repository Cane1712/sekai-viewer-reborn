import type { Handle } from "@sveltejs/kit/hooks";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { createClassicHeadScriptTransform } from "#classic/i18n/head-script.js";
import { getLegacyRedirectPath } from "#classic/legacy-routes.js";
import { base, stripBase, withBase } from "#classic/paths.js";

// Reborn's error handler: one log line with a correlation id, never the URL, headers or cookies.
export { handleError } from "../../src/hooks.server.js";

export const handle: Handle = async ({ event, resolve }) => {
  const pathname = stripBase(event.url.pathname, base);
  if (event.request.method === "GET" || event.request.method === "HEAD") {
    // Only a legacy address without a region reads the saved region, as Reborn's list
    // redirects do; the pages themselves are the same for every visitor.
    const target = getLegacyRedirectPath(pathname, event.url.searchParams, () =>
      event.cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME)
    );
    if (target !== null) {
      // Temporary and uncached: the target can depend on the visitor's saved region.
      return new Response(null, {
        status: 307,
        headers: { location: withBase(target, base), "cache-control": "private, no-store" }
      });
    }
  }
  // The HTML is the same for every visitor: the inline script picks the language and the layout
  // applies the other saved settings after load.
  return resolve(event, { transformPageChunk: createClassicHeadScriptTransform() });
};
