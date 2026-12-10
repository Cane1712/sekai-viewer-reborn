import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import {
  createRequestUiLocaleReader,
  findStoredUiLocale,
  type SupportedUiLocale
} from "@platform/i18n-runtime";
import {
  migrateSharedSettingCookie,
  readCookie,
  readDocumentCookie,
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";

export {
  DEFAULT_UI_LOCALE,
  filterUiLocales,
  getUiLocaleDirection,
  getUiLocaleDisplayNames,
  normalizeUiLocale,
  repoLocaleByUiLocale,
  suggestUiLocales,
  supportedUiLocales,
  uiLocaleNameByCode
} from "@platform/i18n-runtime";
export type { SupportedUiLocale } from "@platform/i18n-runtime";

/** The locale cookie this site wrote before the shared one; still read, no longer written. */
export const LEGACY_UI_LOCALE_COOKIE_NAME = "media_lab_site_ui_locale";
export const SIDEBAR_COLLAPSED_COOKIE_NAME = "media_lab_site_sidebar_collapsed";

/**
 * Saves the selected locale in the cookie shared by every site. The SSR layout
 * load observes it on the next navigation.
 */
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
