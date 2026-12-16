import { building } from "$app/env";
import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { envCookieDomain } from "@platform/ui-shell/shared-settings";
import { envSkinBaseUrl } from "@platform/ui-shell/skin-switch";
import { envWebAnalyticsToken } from "@platform/ui-shell/web-analytics";
import { parseRefererAllowlist } from "@platform/image-composer";

const optionalUrl = envUrl();

// An on/off switch: unset or blank stays "" (off); a set value must be "true" or "false".
const envFlag = (input: string | undefined): string => {
  const value = input?.trim() ?? "";
  if (value === "" || value === "true" || value === "false") return value;
  throw new Error('Value must be "true" or "false".');
};

// Unset values stay "" so image builds need no runtime configuration; server helpers report
// missing API URLs per request. Set URLs must be well formed so a typo fails at startup instead
// of degrading SSR. Client asset URLs throw without a base, so that one is required at startup.
export const variables = defineEnvVars({
  SEKAI_MASTER_API_BASE_URL: { schema: optionalUrl },
  SEKAI_API_BASE_URL: { schema: optionalUrl },
  SEKAI_REMOTE_ASSET_BASE_URL: { schema: optionalUrl },
  // "true" on publicly reachable non-production hosts (such as staging) sends
  // `X-Robots-Tag: noindex, nofollow` on every rendered response; unset or "false" sends nothing
  ROBOTS_NOINDEX: { schema: envFlag },
  // "true" sends edge-cache headers: cacheable page HTML, complete `__data.json` payloads and
  // the GET data endpoints in `endpointCachePolicies` get `Cloudflare-CDN-Cache-Control`, other
  // responses get `private, no-store` (see `src/lib/server/page-cache.ts`); unset or "false"
  // changes no header. Headers only: the visitor-neutral render is always on.
  PAGE_CACHE: { schema: envFlag },
  // hosts whose pages may embed the composed images under /img (see
  // src/lib/server/composed-image.ts): comma-separated, each an exact host or a leading-dot
  // suffix for its subdomains; a request without a Referer is always allowed, any other is 403.
  // Unset or blank turns the check off.
  COMPOSED_IMAGE_ALLOWED_REFERERS: {
    schema: (input) => parseRefererAllowlist(input).join(",")
  },
  // pictures the /img renderer draws and reads at once (see src/lib/server/composed-image.ts):
  // a positive whole number; unset, blank or anything else keeps the defaults (4 draws, 8 reads)
  COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS: { schema: (input) => input?.trim() ?? "" },
  COMPOSED_IMAGE_MAX_CONCURRENT_READS: { schema: (input) => input?.trim() ?? "" },
  PUBLIC_SUPPORT_PAGE_URL: { public: true, schema: optionalUrl },
  // the /support page shows only HTTPS Patreon or Ko-fi URLs and hides anything else
  PUBLIC_PATREON_URL: { public: true, schema: (input) => input ?? "" },
  PUBLIC_KOFI_URL: { public: true, schema: (input) => input ?? "" },
  PUBLIC_TOOLS_SITE_BASE_URL: { public: true, schema: optionalUrl },
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: { public: true, schema: optionalUrl },
  PUBLIC_SEKAI_I18N_BASE_URL: { public: true, schema: optionalUrl },
  // base URL of the classic site (apps/classic-site, see docs/classic-skin); set, the top bar
  // shows the Classic | Reborn switch, unset hides it
  PUBLIC_CLASSIC_SITE_BASE_URL: { public: true, schema: envSkinBaseUrl },
  // parent domain shared by the sites (e.g. sekai.best); unset keeps settings cookies host-only
  PUBLIC_SHARED_COOKIE_DOMAIN: { public: true, schema: envCookieDomain },
  // Cloudflare Web Analytics site token of this site; unset loads no analytics
  PUBLIC_CF_WEB_ANALYTICS_TOKEN: { public: true, schema: envWebAnalyticsToken },
  // "true" draws card thumbnails with frame and icons as one picture composed by the /img
  // endpoint (the layers again if it fails); unset or "false" keeps the layered thumbnails
  PUBLIC_COMPOSED_CARD_THUMBNAILS: { public: true, schema: envFlag },
  PUBLIC_REMOTE_ASSET_BASE_URL: {
    public: true,
    schema: (input) => envUrl({ allowPath: true, required: !building })(input)
  }
});
