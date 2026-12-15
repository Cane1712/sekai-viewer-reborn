// The server and the hydrating render use bundled English so every visitor gets the same HTML;
// after mount the layout activates the visitor's language and the root load fetches it.
import {
  createI18nFormatter,
  resolveI18nMessageBundle,
  type I18nFetcher,
  type I18nFormatter,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import commonSourceMessages from "@platform/i18n-source/tools-site/common.json";
import musicRecommenderSourceMessages from "@platform/i18n-source/tools-site/music-recommender.json";
import serverSourceMessages from "@platform/i18n-source/tools-site/server.json";
import trackerSourceMessages from "@platform/i18n-source/tools-site/tracker.json";
import sharedSourceMessages from "@platform/i18n-source/shared/shared.json";
import {
  getLocalI18nMessages,
  layoutI18nNamespaces,
  loadI18nMessageBundle
} from "#lib/i18n/runtime.js";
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

/** Reborn's tools pages all render with the namespaces its root load fetches. */
export const getRebornRouteNamespaces = (): typeof layoutI18nNamespaces => layoutI18nNamespaces;

/** `pathname` has the base path removed; classic strings override Reborn's. */
export const getEnglishMessages = (pathname: string): I18nMessages => ({
  ...getLocalI18nMessages(getRebornRouteNamespaces()),
  ...getClassicEnglish(getClassicRouteNamespaces(pathname))
});

/** Layers Reborn's messages, classic English, then the classic translation, later ones winning. */
export const loadClassicMessageBundle = async (
  locale: ClassicLocale,
  pathname: string,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  const rebornLocale = toRebornLocale(locale);
  const rebornNamespaces = getRebornRouteNamespaces();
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

/** Null until the root layout activates a locale after hydration. */
export const getActivatedClassicLocale = (): ClassicLocale | null => activatedLocale;

export const activateClassicLocale = (locale: ClassicLocale): void => {
  activatedLocale = locale;
};

/**
 * English on the server and during hydration, then the activated locale's dictionary. A result
 * for a locale the visitor has meanwhile left is dropped.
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

export const createClassicTranslator =
  (messages: I18nMessages): I18nTranslator =>
  (key, fallback) =>
    messages[key] ?? fallback ?? key;

/** Every namespace, the server namespace included. */
export const rebornEnglishSource: I18nMessages = {
  ...sharedSourceMessages,
  ...commonSourceMessages,
  ...serverSourceMessages,
  ...trackerSourceMessages,
  ...musicRecommenderSourceMessages
};

const englishSource: I18nMessages = Object.assign(
  {},
  rebornEnglishSource,
  ...Object.values(classicEnglishByNamespace)
);

/** Formats ICU plurals and `{name}` values; an unusable translation falls back to English. */
export const createClassicFormatter = (locale: string, translate: I18nTranslator): I18nFormatter =>
  createI18nFormatter(locale, translate, englishSource);
