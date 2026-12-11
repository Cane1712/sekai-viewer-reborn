import { getLocalI18nMessages, loadI18nMessageBundle } from "#lib/i18n/runtime.js";
import { getRequestUiLocale, SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
import { fetchGlobalNotices } from "#lib/server/notifications.js";
import { resolveI18nMessageBundle } from "@platform/i18n-runtime";
import { readDateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { readSidebarCollapsedCookie } from "@platform/ui-shell/sidebar-rail";
import { isTrackerSupportedRegion } from "#lib/regions.js";
import packageJson from "../../package.json";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ cookies, fetch, request }) => {
  const uiLocale = getRequestUiLocale({ cookies, request }).locale;
  const namespaces = ["shared", "common", "tracker", "music-recommender"] as const;
  const localMessages = getLocalI18nMessages(namespaces);
  const [i18nMessages, globalNotices] = await Promise.all([
    resolveI18nMessageBundle(
      () => loadI18nMessageBundle(uiLocale, namespaces, fetch),
      localMessages
    ),
    fetchGlobalNotices(fetch)
  ]);

  // The region chosen on any site; the settings region links default to it off the tracker.
  const preferredRegion = cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME) ?? "";

  return {
    i18nMessages,
    uiLocale,
    preferredTrackerRegion: isTrackerSupportedRegion(preferredRegion) ? preferredRegion : null,
    sidebarCollapsed: readSidebarCollapsedCookie(cookies, SIDEBAR_COLLAPSED_COOKIE_NAME),
    dateTimeFormat: readDateTimeFormatPreferences((name) => cookies.get(name)),
    globalNotices,
    siteVersion: packageJson.version
  };
};
