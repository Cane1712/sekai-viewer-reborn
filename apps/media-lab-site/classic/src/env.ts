import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { variables as rebornVariables } from "../../src/env.js";

// Reborn's variables, validated as Reborn validates them so its library code reads the same
// values in this build.
export const variables = defineEnvVars({
  ...rebornVariables,
  // Unset hides the Classic | Reborn switch. A path (`/`) serves Reborn from the same host.
  PUBLIC_REBORN_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  // Unset keeps the drawer's tool links root-relative for a host that routes by path.
  PUBLIC_TOOLS_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) }
});
