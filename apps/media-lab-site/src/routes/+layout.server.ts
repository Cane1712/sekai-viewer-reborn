import { SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
import { fetchGlobalNotices } from "#lib/server/notifications.js";
import { getStoryAssetBase } from "#lib/story/story-resolver.server.js";
import { readDateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { readSidebarCollapsedCookie } from "@platform/ui-shell/sidebar-rail";
import { normalizePrimaryRegion } from "#lib/region-selection.svelte.js";
import packageJson from "../../package.json";
import type { LayoutServerLoad } from "./$types";

// UI text is not rendered from here: `+layout.ts` supplies the locale and the dictionary.
export const load: LayoutServerLoad = async ({ cookies, fetch }) => ({
  // The region chosen on any site; the primary region defaults to it without `?region=`.
  preferredRegion: normalizePrimaryRegion(cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME)),
  sidebarCollapsed: readSidebarCollapsedCookie(cookies, SIDEBAR_COLLAPSED_COOKIE_NAME),
  dateTimeFormat: readDateTimeFormatPreferences((name) => cookies.get(name)),
  globalNotices: await fetchGlobalNotices(fetch),
  siteVersion: packageJson.version,
  // The same resolved base the story pages build asset URLs from; the
  // asset-cache allowlist follows this value instead of re-deriving it on
  // the client, so production deployments with a custom asset base cache
  // exactly what the player fetches.
  assetBase: getStoryAssetBase()
});
