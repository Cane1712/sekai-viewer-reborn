import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { variables as contentVariables } from "../../content-site/src/env.js";
import { variables as mediaLabVariables } from "../../media-lab-site/src/env.js";
import { variables as toolsVariables } from "../../tools-site/src/env.js";

// The three Reborn apps' variables are included so their library code reads the same values in
// this build; where two apps declare one name, content-site's declaration wins. Their site URLs
// (`PUBLIC_CONTENT_SITE_BASE_URL`, `PUBLIC_TOOLS_SITE_BASE_URL`, `PUBLIC_MEDIA_LAB_SITE_BASE_URL`)
// stay unset here: every classic page is on this one site.
export const variables = defineEnvVars({
  ...mediaLabVariables,
  ...toolsVariables,
  ...contentVariables,
  // Base URLs of the Reborn sites a classic page switches to: content, tools and media lab. Set,
  // the app bar shows the Classic | Reborn switch on that site's pages; unset hides it there.
  PUBLIC_REBORN_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  PUBLIC_REBORN_TOOLS_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  PUBLIC_REBORN_MEDIA_LAB_SITE_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  // Extra content-translation names (`<base>/<language>/<namespace>.json`), merged with the
  // community files in the browser. Used as given, not under the classic base path.
  PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) }
});
