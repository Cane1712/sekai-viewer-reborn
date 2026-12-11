import type { LayoutServerLoad } from "./$types";
import {
  loadI18nMessageBundle,
  resolveI18nMessageBundle,
  type I18nNamespace
} from "#lib/i18n/runtime.js";
import {
  DEFAULT_REGION,
  getRequestUiLocale,
  readRequestPreferredRegion,
  SIDEBAR_COLLAPSED_COOKIE_NAME
} from "#lib/i18n/region.js";
import { readDateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import { readSidebarCollapsedCookie } from "@platform/ui-shell/sidebar-rail";
import { fetchGlobalNotices } from "#lib/server/notifications.js";
import packageJson from "../../package.json";

const getRouteI18nNamespaces = (pathname: string): readonly I18nNamespace[] => {
  // always include "error" so +error.svelte can resolve its keys on any path
  if (pathname.startsWith("/card/") || pathname.startsWith("/cards/")) {
    return ["shared", "common", "card", "event", "error"];
  }

  if (pathname.startsWith("/music/") || pathname.startsWith("/musics/")) {
    return ["shared", "common", "music", "error"];
  }

  if (pathname.startsWith("/event/") || pathname.startsWith("/events/")) {
    return ["shared", "common", "event", "error"];
  }

  if (pathname.startsWith("/gacha/") || pathname.startsWith("/gachas/")) {
    return ["shared", "common", "gacha", "error"];
  }

  if (pathname.startsWith("/virtual-live/") || pathname.startsWith("/virtual-lives/")) {
    return ["shared", "common", "virtual-live", "music", "error"];
  }

  if (pathname.startsWith("/character/") || pathname.startsWith("/characters/")) {
    return ["shared", "common", "character", "card", "error"];
  }

  if (pathname.startsWith("/unit/")) {
    return ["shared", "common", "unit", "error"];
  }

  if (pathname.startsWith("/news/")) {
    return ["shared", "common", "home", "error"];
  }

  if (pathname === "/support") {
    return ["shared", "common", "home", "error"];
  }

  if (pathname.startsWith("/missions/")) {
    return ["shared", "common", "mission", "error"];
  }

  if (pathname.startsWith("/honors/")) {
    return ["shared", "common", "honor", "error"];
  }

  if (pathname.startsWith("/mysekai/")) {
    return ["shared", "common", "mysekai", "error"];
  }

  if (pathname.startsWith("/stamps/")) {
    return ["shared", "common", "stamp", "error"];
  }

  if (pathname.startsWith("/comics/")) {
    return ["shared", "common", "comic", "error"];
  }

  if (pathname.startsWith("/costumes/") || pathname.startsWith("/costume/")) {
    return ["shared", "common", "costume", "error"];
  }

  return pathname === "/"
    ? ["shared", "common", "home", "event", "error"]
    : ["shared", "common", "error"];
};

export const load: LayoutServerLoad = async ({ cookies, fetch, request, url }) => {
  const uiLocale = getRequestUiLocale({ cookies, request }).locale;
  const namespaces = getRouteI18nNamespaces(url.pathname);
  const [i18nMessages, globalNotices] = await Promise.all([
    resolveI18nMessageBundle(() => loadI18nMessageBundle(uiLocale, namespaces, fetch), namespaces),
    fetchGlobalNotices(fetch)
  ]);

  return {
    i18nMessages,
    uiLocale,
    preferredRegion: readRequestPreferredRegion(cookies) ?? DEFAULT_REGION,
    sidebarCollapsed: readSidebarCollapsedCookie(cookies, SIDEBAR_COLLAPSED_COOKIE_NAME),
    dateTimeFormat: readDateTimeFormatPreferences((name) => cookies.get(name)),
    globalNotices,
    siteVersion: packageJson.version
  };
};
