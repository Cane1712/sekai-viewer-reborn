import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { variables as rebornVariables } from "../../src/env.js";

// Reborn's variables are included so Reborn's library code reads the same values in this build.
export const variables = defineEnvVars({
  ...rebornVariables,
  // Base URL of this site's Reborn build; set, the app bar shows the Classic | Reborn switch,
  // unset hides it. A path (`/`) serves Reborn from the root of the same host.
  PUBLIC_REBORN_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  // The original viewer's CMS (announcements, comments); unset shows neither
  SEKAI_STRAPI_BASE_URL: { schema: envUrl() },
  // Extra content-translation names (`<base>/<language>/<namespace>.json`), merged with the
  // community files in the browser. Used as given, not under the classic base path.
  PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) }
});
