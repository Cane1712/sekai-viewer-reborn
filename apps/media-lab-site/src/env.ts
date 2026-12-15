import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { envCookieDomain } from "@platform/ui-shell/shared-settings";
import { envSkinBaseUrl } from "@platform/ui-shell/skin-switch";
import { envWebAnalyticsToken } from "@platform/ui-shell/web-analytics";

const optionalUrl = envUrl();

// Unset values stay "" so image builds need no runtime configuration; server helpers report
// missing API URLs per request. Set URLs must be well formed so a typo fails at startup instead
// of degrading SSR.
export const variables = defineEnvVars({
  PUBLIC_SUPPORT_PAGE_URL: { public: true, schema: optionalUrl },
  PUBLIC_CONTENT_SITE_BASE_URL: { public: true, schema: optionalUrl },
  SEKAI_MASTER_API_BASE_URL: { schema: optionalUrl },
  PUBLIC_REMOTE_ASSET_BASE_URL: { public: true, schema: envUrl({ allowPath: true }) },
  SEKAI_API_BASE_URL: { schema: optionalUrl },
  SEKAI_REMOTE_ASSET_BASE_URL: { schema: optionalUrl },
  PUBLIC_SEKAI_I18N_BASE_URL: { public: true, schema: optionalUrl },
  // base URL of the classic site (apps/classic-site, see docs/classic-skin); set, the top bar
  // shows the Classic | Reborn switch, unset hides it
  PUBLIC_CLASSIC_SITE_BASE_URL: { public: true, schema: envSkinBaseUrl },
  // parent domain shared by the sites (e.g. sekai.best); unset keeps settings cookies host-only
  PUBLIC_SHARED_COOKIE_DOMAIN: { public: true, schema: envCookieDomain },
  // Cloudflare Web Analytics site token of this site; unset loads no analytics
  PUBLIC_CF_WEB_ANALYTICS_TOKEN: { public: true, schema: envWebAnalyticsToken }
});
