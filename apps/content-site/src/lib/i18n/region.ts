import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { type SupportedUiLocale } from "#lib/i18n/config.js";
import {
  normalizeUiLocale as normalizeSharedUiLocale,
  createRequestUiLocaleReader,
  findStoredUiLocale
} from "@platform/i18n-runtime";
import {
  migrateSharedSettingCookie,
  readCookie,
  readDocumentCookie,
  resolveSharedSetting,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";

// This site's cookies from before the settings shared by every site; still read as a fallback
// (and copied to the shared cookies once), no longer written.
export const LEGACY_UI_LOCALE_COOKIE_NAME = "content_site_ui_locale";
export const LEGACY_PREFERRED_REGION_COOKIE_NAME = "content_site_preferred_region";
export const SIDEBAR_COLLAPSED_COOKIE_NAME = "content_site_sidebar_collapsed";
// Still written: other content-site tabs follow a region change through its `storage` event.
export const PREFERRED_REGION_STORAGE_KEY = "content_site_preferred_region";
export const PREFERRED_REGION_CHANGE_EVENT = "content-site-preferred-region-change";

const LEGACY_HOME_REGION_STORAGE_KEY = "home-region";

export const DEFAULT_REGION: SupportedRegion = "jp";
export const DEFAULT_UI_LOCALE: SupportedUiLocale = "zh-CN";

export const normalizeRegion = (
  value: string | null | undefined,
  fallback: SupportedRegion = DEFAULT_REGION
): SupportedRegion => {
  if (!value) {
    return fallback;
  }

  return supportedRegions.includes(value as SupportedRegion)
    ? (value as SupportedRegion)
    : fallback;
};

export const normalizeUiLocale = (
  value: string | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): SupportedUiLocale => normalizeSharedUiLocale(value, fallback);

export type { UiLocaleRequest } from "@platform/i18n-runtime";

/**
 * The UI locale for a server request: the shared cookie, then this site's legacy cookie; see
 * `createRequestUiLocaleReader`.
 */
export const getRequestUiLocale = createRequestUiLocaleReader(
  [SHARED_UI_LOCALE_COOKIE_NAME, LEGACY_UI_LOCALE_COOKIE_NAME],
  DEFAULT_UI_LOCALE
);

/** Saves the selected locale in the cookie shared by every site. */
export const persistUiLocale = (locale: SupportedUiLocale): void =>
  writeSharedSettingCookie(SHARED_UI_LOCALE_COOKIE_NAME, locale, PUBLIC_SHARED_COOKIE_DOMAIN);

/** Copies a locale saved only in this site's legacy cookie to the shared cookie. */
export const migrateUiLocaleCookie = (): void => {
  migrateSharedSettingCookie(
    SHARED_UI_LOCALE_COOKIE_NAME,
    readCookie(readDocumentCookie(), LEGACY_UI_LOCALE_COOKIE_NAME),
    findStoredUiLocale,
    PUBLIC_SHARED_COOKIE_DOMAIN
  );
};

const parseStoredRegion = (value: string): SupportedRegion | null =>
  supportedRegions.includes(value as SupportedRegion) ? (value as SupportedRegion) : null;

/** The saved region of a server request: the shared cookie, then this site's legacy cookie. */
export const readRequestPreferredRegion = (cookies: {
  get: (name: string) => string | undefined;
}): SupportedRegion | null =>
  resolveSharedSetting(
    cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME),
    cookies.get(LEGACY_PREFERRED_REGION_COOKIE_NAME),
    parseStoredRegion
  ).value;

const writePreferredRegionPersistence = (region: SupportedRegion): void => {
  localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, region);
  writeSharedSettingCookie(
    SHARED_PREFERRED_REGION_COOKIE_NAME,
    region,
    PUBLIC_SHARED_COOKIE_DOMAIN
  );
};

export const resolvePreferredRegion = (): SupportedRegion => {
  if (typeof window === "undefined") {
    return DEFAULT_REGION;
  }

  const cookieRegion =
    typeof document === "undefined"
      ? null
      : migrateSharedSettingCookie(
          SHARED_PREFERRED_REGION_COOKIE_NAME,
          readCookie(readDocumentCookie(), LEGACY_PREFERRED_REGION_COOKIE_NAME),
          parseStoredRegion,
          PUBLIC_SHARED_COOKIE_DOMAIN
        );
  const persistedRegion = localStorage.getItem(PREFERRED_REGION_STORAGE_KEY);
  if (cookieRegion !== null) {
    if (persistedRegion !== cookieRegion) {
      localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, cookieRegion);
    }
    return cookieRegion;
  }

  if (persistedRegion !== null) {
    const normalizedRegion = normalizeRegion(persistedRegion, DEFAULT_REGION);
    writePreferredRegionPersistence(normalizedRegion);
    return normalizedRegion;
  }

  const legacyHomeRegion = localStorage.getItem(LEGACY_HOME_REGION_STORAGE_KEY);
  if (legacyHomeRegion === null) {
    return DEFAULT_REGION;
  }

  const migratedRegion = normalizeRegion(legacyHomeRegion, DEFAULT_REGION);
  writePreferredRegionPersistence(migratedRegion);
  localStorage.removeItem(LEGACY_HOME_REGION_STORAGE_KEY);
  return migratedRegion;
};

export const persistPreferredRegion = (region: SupportedRegion): void => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const normalizedRegion = normalizeRegion(region, DEFAULT_REGION);
  writePreferredRegionPersistence(normalizedRegion);
  window.dispatchEvent(
    new CustomEvent<SupportedRegion>(PREFERRED_REGION_CHANGE_EVENT, { detail: normalizedRegion })
  );
};
