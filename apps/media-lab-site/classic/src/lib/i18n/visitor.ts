// The visitor's language in the browser, chosen as the inline head script chooses it.
import { readCookie, readDocumentCookie } from "@platform/ui-shell/shared-settings";
import { UI_LOCALE_COOKIE_NAMES } from "#lib/i18n/client-locale.js";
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
