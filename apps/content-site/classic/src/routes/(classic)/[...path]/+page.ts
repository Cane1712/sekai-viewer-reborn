import { browser } from "$app/env";
import { PUBLIC_MEDIA_LAB_SITE_BASE_URL, PUBLIC_TOOLS_SITE_BASE_URL } from "$app/env/public";
import { error, redirect } from "@sveltejs/kit";
import { resolvePreferredRegion } from "#lib/i18n/region.js";
import { base, stripBase } from "#classic/paths.js";
import { legacyRedirectLocation } from "#classic/routing.js";
import type { PageLoad } from "./$types";

// Any path no page serves answers 404 inside the classic shell; without this route SvelteKit
// would render its error page outside the `(classic)` layout. An address of the original viewer
// reached by a link inside the app moves on here, as the server hook moves it on a full load.
export const load: PageLoad = ({ url }) => {
  if (browser) {
    const location = legacyRedirectLocation(
      stripBase(url.pathname, base),
      url.search,
      resolvePreferredRegion,
      { tools: PUBLIC_TOOLS_SITE_BASE_URL, mediaLab: PUBLIC_MEDIA_LAB_SITE_BASE_URL },
      base
    );
    if (location !== null) redirect(307, location);
  }
  error(404, "Not Found");
};
