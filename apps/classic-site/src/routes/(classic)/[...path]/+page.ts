import { browser } from "$app/env";
import { error, redirect } from "@sveltejs/kit";
import { resolvePreferredRegion } from "#content/lib/i18n/region.js";
import { base, stripBase } from "#classic/paths.js";
import { legacyRedirectLocation } from "#classic/routing.js";
import type { PageLoad } from "./$types";

// Any path no page serves answers 404 inside the classic shell; without this route SvelteKit
// would render its error page outside the `(classic)` layout. An address of the original viewer
// reached by a link inside the app moves on here, as the server hook moves it on a full load.
export const load: PageLoad = ({ url }) => {
  if (browser) {
    const target = legacyRedirectLocation(
      stripBase(url.pathname, base),
      url.search,
      resolvePreferredRegion,
      base
    );
    if (target !== null) redirect(307, target.location);
  }
  error(404, "Not Found");
};
