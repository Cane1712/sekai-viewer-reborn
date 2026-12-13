import { resolveVisitorUiLocale as resolveSharedVisitorUiLocale } from "@platform/i18n-runtime";
import { SHARED_UI_LOCALE_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { DEFAULT_UI_LOCALE, type SupportedUiLocale } from "./config";
import { LEGACY_UI_LOCALE_COOKIE_NAME } from "./region";

/** The dependency the root load declares; invalidating it re-reads the activated locale. */
export const UI_LOCALE_DEPENDENCY = "tools-site:ui-locale";

/** The saved-locale cookies in precedence order: the shared one, then this site's legacy one. */
export const UI_LOCALE_COOKIE_NAMES = [
  SHARED_UI_LOCALE_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME
] as const;

/** The visitor's UI locale in the browser; the inline head script picks the same before paint. */
export const resolveVisitorUiLocale = (): SupportedUiLocale =>
  resolveSharedVisitorUiLocale(UI_LOCALE_COOKIE_NAMES, DEFAULT_UI_LOCALE);
