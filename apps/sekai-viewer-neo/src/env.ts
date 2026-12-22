import { building } from "$app/env";
import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { envCookieDomain } from "@platform/ui-shell/shared-settings";

// An on/off switch: unset or blank stays "" (off); a set value must be "true" or "false".
const envFlag = (input: string | undefined): string => {
  const value = input?.trim() ?? "";
  if (value === "" || value === "true" || value === "false") return value;
  throw new Error('Value must be "true" or "false".');
};

// Unset values stay "" so image builds need no runtime configuration. Set URLs must be well
// formed so a typo fails at startup. Pages report an unset master API URL per request; asset URLs
// are built in the browser too, so their base is required when the server starts.
export const variables = defineEnvVars({
  SEKAI_MASTER_API_BASE_URL: { schema: envUrl() },
  // sekai-api (ranking borders of events); unset shows the ranking as unavailable
  SEKAI_API_BASE_URL: { schema: envUrl() },
  // Patreon API v2 creator access token and campaign id for the supporters on /support; unset
  // leaves the list out. Server-only: the token can read members' emails.
  PATREON_ACCESS_TOKEN: { schema: (input) => input ?? "" },
  PATREON_CAMPAIGN_ID: { schema: (input) => input ?? "" },
  // 爱发电 (afdian) creator user id and API token (afdian.com/dashboard/dev) for its supporters on
  // /support; unset leaves them out. Server-only: the token can read orders with addresses.
  AFDIAN_USER_ID: { schema: (input) => input ?? "" },
  AFDIAN_API_TOKEN: { schema: (input) => input ?? "" },
  // The key Neo's push routes send sekai-api (`X-Push-Key`) to keep a browser's reminder
  // subscription; unset answers them 503. Not the ranking-write key.
  PUSH_API_KEY: { schema: (input) => input ?? "" },
  // "true" lets Cloudflare keep pages, layer data, endpoints and legacy redirects
  // (`#lib/server/page-cache`); unset or "false" sends no edge headers.
  PAGE_CACHE: { schema: envFlag },
  // "true" keeps a non-production host out of search indexes (`X-Robots-Tag: noindex, nofollow`
  // on every rendered response, `#lib/server/robots`); unset or "false" adds nothing.
  ROBOTS_NOINDEX: { schema: envFlag },
  // Absolute asset base the server reads card art from for composed pictures (`/img`); unset
  // uses PUBLIC_REMOTE_ASSET_BASE_URL when that one is absolute.
  SEKAI_REMOTE_ASSET_BASE_URL: { schema: envUrl() },
  // Hosts whose pages may embed composed pictures (`@platform/image-composer`'s Referer list:
  // exact names or a leading-dot suffix); empty checks nothing.
  COMPOSED_IMAGE_ALLOWED_REFERERS: { schema: (input) => input ?? "" },
  // "true" draws card thumbnails, the card share picture and link previews as pictures composed
  // by `/img` (thumbnails fall back to their layers); unset or "false" keeps the layers and
  // turns `/img` off (404).
  PUBLIC_COMPOSED_CARD_THUMBNAILS: { public: true, schema: envFlag },
  PUBLIC_REMOTE_ASSET_BASE_URL: {
    public: true,
    schema: (input) => envUrl({ allowPath: true, required: !building })(input)
  },
  PUBLIC_SEKAI_I18N_BASE_URL: { public: true, schema: envUrl() },
  // parent domain shared by the sites (e.g. sekai.best); unset keeps settings cookies host-only
  PUBLIC_SHARED_COOKIE_DOMAIN: { public: true, schema: envCookieDomain },
  // Keycloak sign-in (DESIGN.md › Account): the realm's issuer URL and Neo's public client; with
  // either unset, sign-in and the account sync are hidden.
  PUBLIC_OIDC_ISSUER_URL: { public: true, schema: envUrl() },
  PUBLIC_OIDC_CLIENT_ID: { public: true, schema: (input) => input?.trim() ?? "" },
  // donation links on /support; unset (or not the provider's own https link) hides them
  PUBLIC_PATREON_URL: { public: true, schema: (input) => input ?? "" },
  PUBLIC_KOFI_URL: { public: true, schema: (input) => input ?? "" },
  // 爱发电 (afdian), offered first to visitors from mainland China; same rule as the two above
  PUBLIC_AFDIAN_URL: { public: true, schema: (input) => input ?? "" },
  // AdSense (`#lib/ads`): the publisher ("ca-pub-…") and one ad unit id per place; a place without
  // a valid unit, or no valid publisher, shows no ad and loads no ad script
  PUBLIC_ADSENSE_CLIENT: { public: true, schema: (input) => input ?? "" },
  PUBLIC_ADSENSE_SLOT_NOW: { public: true, schema: (input) => input ?? "" },
  PUBLIC_ADSENSE_SLOT_LIST: { public: true, schema: (input) => input ?? "" },
  PUBLIC_ADSENSE_SLOT_DETAIL: { public: true, schema: (input) => input ?? "" }
});
