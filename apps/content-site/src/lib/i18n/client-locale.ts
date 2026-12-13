import { resolveVisitorUiLocale as resolveSharedVisitorUiLocale } from "@platform/i18n-runtime";
import { SHARED_UI_LOCALE_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import type { SupportedUiLocale } from "./config";
import { DEFAULT_UI_LOCALE, LEGACY_UI_LOCALE_COOKIE_NAME } from "./region";

export {
  activateUiLocale,
  getActivatedUiLocale,
  I18N_PENDING_ATTRIBUTE,
  revealPendingUiText
} from "@platform/i18n-runtime";

/** The dependency the root load declares; invalidating it re-reads the activated locale. */
export const UI_LOCALE_DEPENDENCY = "content-site:ui-locale";

/** The saved-locale cookies in precedence order: the shared one, then this site's legacy one. */
export const UI_LOCALE_COOKIE_NAMES = [
  SHARED_UI_LOCALE_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME
] as const;

/**
 * The visitor's UI locale in the browser: the shared locale cookie, then this site's legacy
 * cookie, then `navigator.languages`, then the site default. The inline head script
 * (`src/lib/i18n/head-script.ts`) does the same before first paint.
 */
export const resolveVisitorUiLocale = (): SupportedUiLocale =>
  resolveSharedVisitorUiLocale(UI_LOCALE_COOKIE_NAMES, DEFAULT_UI_LOCALE);
