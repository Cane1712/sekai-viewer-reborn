// The visitor's language in the browser, as the inline head script (./head-script.ts) picks it
// before first paint: the saved cookies Reborn reads, then `navigator.languages`, then English.
import { readCookie, readDocumentCookie } from "@platform/ui-shell/shared-settings";
import { UI_LOCALE_COOKIE_NAMES } from "#content/lib/i18n/client-locale.js";
import { resolveClassicLocale, type ClassicLocale } from "./locales";
import { offeredClassicLocales } from "./messages";

const readBrowserLanguages = (): readonly string[] => {
  try {
    return navigator.languages;
  } catch {
    return [];
  }
};

export const resolveVisitorClassicLocale = (): ClassicLocale => {
  const cookies = readDocumentCookie();
  return resolveClassicLocale(
    UI_LOCALE_COOKIE_NAMES.map((name) => readCookie(cookies, name)),
    readBrowserLanguages(),
    offeredClassicLocales
  );
};
