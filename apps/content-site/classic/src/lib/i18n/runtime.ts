// The server and the hydrating render use bundled English, so every visitor gets the same HTML;
// after mount the layout activates the visitor's language. A page's dictionary is Reborn's
// messages for the path with the classic strings on top.
import {
  createI18nFormatter,
  resolveI18nMessageBundle,
  type I18nFetcher,
  type I18nFormatter,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import { getRouteI18nNamespaces } from "#lib/i18n/route-namespaces.js";
import { getLocalI18nMessages, loadI18nMessageBundle } from "#lib/i18n/runtime.js";
import { localSourceMessagesByNamespace } from "#lib/i18n/source-messages.js";
import { DEFAULT_CLASSIC_LOCALE, toRebornLocale, type ClassicLocale } from "./locales";
import {
  classicEnglishByNamespace,
  getClassicEnglish,
  getClassicRouteNamespaces,
  loadClassicTranslations
} from "./messages";

/** The dependency the root load declares; invalidating it re-reads the activated locale. */
export const CLASSIC_UI_LOCALE_DEPENDENCY = "classic:ui-locale";

export type ClassicUiText = {
  readonly uiLocale: ClassicLocale;
  readonly i18nMessages: I18nMessages;
};

/** The bundled English of a path (base path removed): Reborn's, then the classic strings. */
export const getEnglishMessages = (pathname: string): I18nMessages => ({
  ...getLocalI18nMessages(getRouteI18nNamespaces(pathname)),
  ...getClassicEnglish(getClassicRouteNamespaces(pathname))
});

/**
 * The dictionary of a path in `locale`: Reborn's messages in the matching Reborn language
 * (English where Reborn has none), then classic English, then the classic translation.
 */
export const loadClassicMessageBundle = async (
  locale: ClassicLocale,
  pathname: string,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  const rebornLocale = toRebornLocale(locale);
  const rebornNamespaces = getRouteI18nNamespaces(pathname);
  const classicNamespaces = getClassicRouteNamespaces(pathname);
  const [rebornMessages, classicTranslations] = await Promise.all([
    rebornLocale === "en"
      ? getLocalI18nMessages(rebornNamespaces)
      : loadI18nMessageBundle(rebornLocale, rebornNamespaces, fetcher),
    loadClassicTranslations(locale, classicNamespaces)
  ]);
  return {
    ...rebornMessages,
    ...getClassicEnglish(classicNamespaces),
    ...classicTranslations
  };
};

// Browser only: the server always renders the bundled English and never reads this.
let activatedLocale: ClassicLocale | null = null;

/** The visitor's locale once the root layout has activated it, or null before (hydration). */
export const getActivatedClassicLocale = (): ClassicLocale | null => activatedLocale;

export const activateClassicLocale = (locale: ClassicLocale): void => {
  activatedLocale = locale;
};

/**
 * The root load's UI text, as `loadUiText` of @platform/i18n-runtime does for Reborn: English on
 * the server and during hydration, then the activated locale's dictionary (English after a
 * timeout or a failure). A result for a locale the visitor has meanwhile left is dropped.
 */
export const loadClassicUiText = async (
  browser: boolean,
  pathname: string,
  fetcher?: I18nFetcher
): Promise<ClassicUiText> => {
  const english = getEnglishMessages(pathname);
  const readLocale = (): ClassicLocale =>
    (browser ? activatedLocale : null) ?? DEFAULT_CLASSIC_LOCALE;
  for (;;) {
    const uiLocale = readLocale();
    const i18nMessages =
      uiLocale === "en"
        ? english
        : await resolveI18nMessageBundle(
            () => loadClassicMessageBundle(uiLocale, pathname, fetcher),
            english
          );
    if (readLocale() === uiLocale) return { uiLocale, i18nMessages };
  }
};

/** A plain lookup: the message, else `fallback`, else the key. */
export const createClassicTranslator =
  (messages: I18nMessages): I18nTranslator =>
  (key, fallback) =>
    messages[key] ?? fallback ?? key;

// Every English source message, Reborn's then classic's, as the formatter's fallback text.
const englishSource: I18nMessages = Object.assign(
  {},
  ...Object.values(localSourceMessagesByNamespace),
  ...Object.values(classicEnglishByNamespace)
);

/** Formats ICU plurals and `{name}` values; an unusable translation falls back to English. */
export const createClassicFormatter = (locale: string, translate: I18nTranslator): I18nFormatter =>
  createI18nFormatter(locale, translate, englishSource);
