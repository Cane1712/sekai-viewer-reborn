// The server and the hydrating render use bundled English, so every visitor gets the same HTML;
// after mount the layout activates the visitor's language. A page's dictionary is Reborn's
// messages for the path with the classic strings on top. Reborn's messages come from the Reborn
// app the page comes from: content's for its pages; for a tools or media lab page, content's
// shell and error namespaces (the layout and the error page are content's) with that app's
// dictionaries on top, fetched from that app's folder of the dictionary repository.
import {
  createI18nFormatter,
  resolveI18nMessageBundle,
  type I18nFetcher,
  type I18nFormatter,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import { getRouteI18nNamespaces } from "#content/lib/i18n/route-namespaces.js";
import { getLocalI18nMessages, loadI18nMessageBundle } from "#content/lib/i18n/runtime.js";
import { localSourceMessagesByNamespace } from "#content/lib/i18n/source-messages.js";
import * as mediaLab from "#media-lab/lib/i18n/runtime.js";
import { localSourceMessagesByNamespace as mediaLabSourceMessagesByNamespace } from "#media-lab/lib/i18n/source-messages.js";
import * as tools from "#tools/lib/i18n/runtime.js";
import commonToolsSourceMessages from "@platform/i18n-source/tools-site/common.json";
import musicRecommenderToolsSourceMessages from "@platform/i18n-source/tools-site/music-recommender.json";
import serverToolsSourceMessages from "@platform/i18n-source/tools-site/server.json";
import trackerToolsSourceMessages from "@platform/i18n-source/tools-site/tracker.json";
import { rebornAppOf } from "../reborn-apps";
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

/** Reborn's bundled English of a path (base path removed), of the app the page comes from. */
const getRebornEnglish = (pathname: string): I18nMessages => {
  const content = getLocalI18nMessages(getRouteI18nNamespaces(pathname));
  switch (rebornAppOf(pathname)) {
    case "tools":
      return { ...content, ...tools.getLocalI18nMessages(tools.layoutI18nNamespaces) };
    case "mediaLab":
      return { ...content, ...mediaLab.getLocalI18nMessages(mediaLab.mediaLabI18nNamespaces) };
    default:
      return content;
  }
};

/** Reborn's messages of a path in a Reborn language other than English. */
const loadRebornMessages = async (
  rebornLocale: string,
  pathname: string,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  const content = loadI18nMessageBundle(rebornLocale, getRouteI18nNamespaces(pathname), fetcher);
  const app = rebornAppOf(pathname);
  if (app === "content") return content;
  const [contentMessages, appMessages] = await Promise.all([
    content,
    app === "tools"
      ? tools.loadI18nMessageBundle(rebornLocale, tools.layoutI18nNamespaces, fetcher)
      : mediaLab.loadI18nMessageBundle(rebornLocale, mediaLab.mediaLabI18nNamespaces, fetcher)
  ]);
  return { ...contentMessages, ...appMessages };
};

/** The bundled English of a path (base path removed): Reborn's, then the classic strings. */
export const getEnglishMessages = (pathname: string): I18nMessages => ({
  ...getRebornEnglish(pathname),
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
  const classicNamespaces = getClassicRouteNamespaces(pathname);
  const [rebornMessages, classicTranslations] = await Promise.all([
    rebornLocale === "en"
      ? getRebornEnglish(pathname)
      : loadRebornMessages(rebornLocale, pathname, fetcher),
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

// Every English source message, Reborn's then classic's, as the formatter's fallback text. Where
// two Reborn apps use one key, content's English wins.
const englishSource: I18nMessages = Object.assign(
  {},
  commonToolsSourceMessages,
  serverToolsSourceMessages,
  trackerToolsSourceMessages,
  musicRecommenderToolsSourceMessages,
  ...Object.values(mediaLabSourceMessagesByNamespace),
  ...Object.values(localSourceMessagesByNamespace),
  ...Object.values(classicEnglishByNamespace)
);

/** Formats ICU plurals and `{name}` values; an unusable translation falls back to English. */
export const createClassicFormatter = (locale: string, translate: I18nTranslator): I18nFormatter =>
  createI18nFormatter(locale, translate, englishSource);
