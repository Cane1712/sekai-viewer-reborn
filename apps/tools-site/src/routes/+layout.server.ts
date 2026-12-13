import { SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
import { fetchGlobalNotices } from "#lib/server/notifications.js";
import { readDateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { readSidebarCollapsedCookie } from "@platform/ui-shell/sidebar-rail";
import { isTrackerSupportedRegion } from "#lib/regions.js";
import packageJson from "../../package.json";
import type { LayoutServerLoad } from "./$types";

// UI text is not rendered from here: `+layout.ts` supplies the locale and the dictionary.
export const load: LayoutServerLoad = async ({ cookies, fetch }) => {
  // The region chosen on any site; the settings region links default to it off the tracker.
  const preferredRegion = cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME) ?? "";

  return {
    preferredTrackerRegion: isTrackerSupportedRegion(preferredRegion) ? preferredRegion : null,
    sidebarCollapsed: readSidebarCollapsedCookie(cookies, SIDEBAR_COLLAPSED_COOKIE_NAME),
    dateTimeFormat: readDateTimeFormatPreferences((name) => cookies.get(name)),
    globalNotices: await fetchGlobalNotices(fetch),
    siteVersion: packageJson.version
  };
};
