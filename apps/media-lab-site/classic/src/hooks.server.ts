import type { Cookies } from "@sveltejs/kit";
import type { Handle } from "@sveltejs/kit/hooks";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { normalizePrimaryRegion } from "#lib/region-selection.svelte.js";
import { createClassicHeadScriptTransform } from "#classic/i18n/head-script.js";
import { getLegacyRedirect } from "#classic/legacy-routes.js";
import { base, stripBase, withBase } from "#classic/paths.js";

/**
 * A selector leaf without `?region=` goes to the story in the visitor's saved region; that
 * answer is the visitor's own and is not cached. The cookie is read for that answer only.
 */
const legacyRedirect = (url: URL, cookies: Cookies): Response | null => {
  const pathname = stripBase(url.pathname, base);
  if (pathname === url.pathname && base !== "") return null;
  const target = getLegacyRedirect(pathname, url.search, () =>
    normalizePrimaryRegion(cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME))
  );
  if (!target) return null;
  return new Response(null, {
    status: target.personal ? 307 : 308,
    headers: {
      location: withBase(target.location),
      ...(target.personal ? { "cache-control": "private, no-store" } : {})
    }
  });
};

export const handle: Handle = async ({ event, resolve }) => {
  if (event.request.method === "GET" || event.request.method === "HEAD") {
    const redirect = legacyRedirect(event.url, event.cookies);
    if (redirect) return redirect;
  }
  // The HTML is the same for every visitor: the inline script picks the language and the layout
  // applies the other saved settings after load.
  return resolve(event, { transformPageChunk: createClassicHeadScriptTransform() });
};
