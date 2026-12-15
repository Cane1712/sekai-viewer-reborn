// The server and the hydrating render use bundled English, so every visitor gets the same HTML;
// after mount the layout activates the visitor's language and the root load fetches its
// dictionaries: Reborn's media lab messages with the classic strings on top.
import {
  createI18nFormatter,
  resolveI18nMessageBundle,
  type I18nFetcher,
  type I18nFormatter,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import {
  getLocalI18nMessages,
  loadI18nMessageBundle,
  mediaLabI18nNamespaces
} from "#lib/i18n/runtime.js";
import { localSourceMessagesByNamespace } from "#lib/i18n/source-messages.js";
import { DEFAULT_CLASSIC_LOCALE, toRebornLocale, type ClassicLocale } from "./locales";
import {
  classicEnglishByNamespace,
  classicPageNamespaces,
  getClassicEnglish,
  loadClassicTranslations
} from "./messages";

/** The dependency the root load declares; invalidating it re-reads the activated locale. */
export const CLASSIC_UI_LOCALE_DEPENDENCY = "classic:ui-locale";

export type ClassicUiText = {
  readonly uiLocale: ClassicLocale;
  readonly i18nMessages: I18nMessages;
};

export const getEnglishMessages = (): I18nMessages => ({
  ...getLocalI18nMessages(mediaLabI18nNamespaces),
  ...getClassicEnglish(classicPageNamespaces)
});

/**
 * The dictionary in `locale`: Reborn's messages in the matching Reborn language (English where
 * Reborn has none), then classic English, then the classic translation.
 */
export const loadClassicMessageBundle = async (
  locale: ClassicLocale,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  const rebornLocale = toRebornLocale(locale);
  const [rebornMessages, classicTranslations] = await Promise.all([
    rebornLocale === "en"
      ? getLocalI18nMessages(mediaLabI18nNamespaces)
      : loadI18nMessageBundle(rebornLocale, mediaLabI18nNamespaces, fetcher),
    loadClassicTranslations(locale, classicPageNamespaces)
  ]);
  return {
    ...rebornMessages,
    ...getClassicEnglish(classicPageNamespaces),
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
 * English on the server and during hydration, then the activated locale's dictionary (English
 * after a timeout or a failure). A result for a locale the visitor has meanwhile left is dropped.
 */
export const loadClassicUiText = async (
  browser: boolean,
  fetcher?: I18nFetcher
): Promise<ClassicUiText> => {
  const english = getEnglishMessages();
  const readLocale = (): ClassicLocale =>
    (browser ? activatedLocale : null) ?? DEFAULT_CLASSIC_LOCALE;
  for (;;) {
    const uiLocale = readLocale();
    const i18nMessages =
      uiLocale === "en"
        ? english
        : await resolveI18nMessageBundle(
            () => loadClassicMessageBundle(uiLocale, fetcher),
            english
          );
    if (readLocale() === uiLocale) return { uiLocale, i18nMessages };
  }
};

export const createClassicTranslator =
  (messages: I18nMessages): I18nTranslator =>
  (key, fallback) =>
    messages[key] ?? fallback ?? key;

const englishSource: I18nMessages = Object.assign(
  {},
  ...Object.values(localSourceMessagesByNamespace),
  ...Object.values(classicEnglishByNamespace)
);

/** Formats ICU plurals and `{name}` values; an unusable translation falls back to English. */
export const createClassicFormatter = (locale: string, translate: I18nTranslator): I18nFormatter =>
  createI18nFormatter(locale, translate, englishSource);
