import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { variables as rebornVariables } from "../../src/env.js";

// Reborn's variables are validated as Reborn validates them, so Reborn's library code reads the
// same values in this build.
export const variables = defineEnvVars({
  ...rebornVariables,
  // Unset hides the Classic | Reborn switch. A path (`/`) serves Reborn from the same host.
  PUBLIC_REBORN_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  // Unset keeps the drawer's media lab links root-relative, for a host that routes by path.
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: { public: true, schema: envUrl() },
  // Static `<base>/<language>/<namespace>.json` files of extra content names. Used as given, not
  // under the base path; unset, only the community files are used.
  PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) }
});
