import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import type { SupportedUiLocale } from "#lib/i18n/config.js";
import { createRequestUiLocaleReader, findStoredUiLocale } from "@platform/i18n-runtime";
import {
  migrateSharedSettingCookie,
  readCookie,
  readDocumentCookie,
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";

export { DEFAULT_UI_LOCALE, normalizeUiLocale, type SupportedUiLocale } from "#lib/i18n/config.js";

/** The locale cookie this site wrote before the shared one; still read, no longer written. */
export const LEGACY_UI_LOCALE_COOKIE_NAME = "tools_site_ui_locale";
export const SIDEBAR_COLLAPSED_COOKIE_NAME = "tools_site_sidebar_collapsed";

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

export type { UiLocaleRequest } from "@platform/i18n-runtime";

/** The UI locale for a server request: the shared cookie, then the legacy one; see `createRequestUiLocaleReader`. */
export const getRequestUiLocale = createRequestUiLocaleReader([
  SHARED_UI_LOCALE_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME
]);
