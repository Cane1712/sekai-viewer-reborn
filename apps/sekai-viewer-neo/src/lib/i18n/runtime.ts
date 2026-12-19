import { browser } from "$app/env";
import { PUBLIC_SEKAI_I18N_BASE_URL } from "$app/env/public";
import {
  createI18nFormatter,
  createRemoteI18nRuntime,
  createScopedI18nLoader,
  type I18nFetcher,
  type I18nFormatter,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import { trimTrailingSlashes } from "@platform/sekai-domain";
import commonSourceMessages from "@platform/i18n-source/sekai-viewer-neo/common.json";
import contentSourceMessages from "@platform/i18n-source/sekai-viewer-neo/content.json";
import nowSourceMessages from "@platform/i18n-source/sekai-viewer-neo/now.json";
import findSourceMessages from "@platform/i18n-source/sekai-viewer-neo/find.json";
import charactersSourceMessages from "@platform/i18n-source/sekai-viewer-neo/characters.json";
import librarySourceMessages from "@platform/i18n-source/sekai-viewer-neo/library.json";
import meSourceMessages from "@platform/i18n-source/sekai-viewer-neo/me.json";
import cardSourceMessages from "@platform/i18n-source/sekai-viewer-neo/card.json";
import eventSourceMessages from "@platform/i18n-source/sekai-viewer-neo/event.json";
import songSourceMessages from "@platform/i18n-source/sekai-viewer-neo/song.json";
import gachaSourceMessages from "@platform/i18n-source/sekai-viewer-neo/gacha.json";
import liveSourceMessages from "@platform/i18n-source/sekai-viewer-neo/live.json";
import readerSourceMessages from "@platform/i18n-source/sekai-viewer-neo/reader.json";
import modelSourceMessages from "@platform/i18n-source/sekai-viewer-neo/model.json";
import mysekaiSourceMessages from "@platform/i18n-source/sekai-viewer-neo/mysekai.json";
import missionsSourceMessages from "@platform/i18n-source/sekai-viewer-neo/missions.json";
import newsSourceMessages from "@platform/i18n-source/sekai-viewer-neo/news.json";
import unitSourceMessages from "@platform/i18n-source/sekai-viewer-neo/unit.json";
import costumeSourceMessages from "@platform/i18n-source/sekai-viewer-neo/costume.json";
import aboutSourceMessages from "@platform/i18n-source/sekai-viewer-neo/about.json";
import sharedSourceMessages from "@platform/i18n-source/shared/shared.json";
import { normalizeUiLocale, repoLocaleByUiLocale, type SupportedUiLocale } from "./config.js";

// "common" holds the shell; each area of the site has its own file so they can change apart.
export const neoI18nNamespaces = [
  "shared",
  "common",
  "content",
  "now",
  "find",
  "characters",
  "library",
  "me",
  "card",
  "event",
  "song",
  "gacha",
  "live",
  "reader",
  "model",
  "mysekai",
  "missions",
  "news",
  "unit",
  "costume",
  "about"
] as const;
export type I18nNamespace = (typeof neoI18nNamespaces)[number];

/** The namespaces every page renders with; the root load fetches them for the visitor. */
export const layoutI18nNamespaces = neoI18nNamespaces satisfies readonly I18nNamespace[];

const DEFAULT_SEKAI_I18N_BASE_URL = "https://sekai-world.github.io/sekai-i18n-reborn";
const localSourceMessagesByNamespace: Record<I18nNamespace, I18nMessages> = {
  shared: sharedSourceMessages,
  common: commonSourceMessages,
  content: contentSourceMessages,
  now: nowSourceMessages,
  find: findSourceMessages,
  characters: charactersSourceMessages,
  library: librarySourceMessages,
  me: meSourceMessages,
  card: cardSourceMessages,
  event: eventSourceMessages,
  song: songSourceMessages,
  gacha: gachaSourceMessages,
  live: liveSourceMessages,
  reader: readerSourceMessages,
  model: modelSourceMessages,
  mysekai: mysekaiSourceMessages,
  missions: missionsSourceMessages,
  news: newsSourceMessages,
  unit: unitSourceMessages,
  costume: costumeSourceMessages,
  about: aboutSourceMessages
};

const toRepoLocale = (locale: SupportedUiLocale): string => repoLocaleByUiLocale[locale] ?? "en";

/** The dictionary host and path, without a trailing slash. */
export const getI18nBaseUrl = (): string =>
  trimTrailingSlashes(PUBLIC_SEKAI_I18N_BASE_URL?.trim() || DEFAULT_SEKAI_I18N_BASE_URL);

/**
 * The dictionary file of a namespace, relative to the locale directory: Neo's own strings live
 * under `<repoLocale>/sekai-viewer-neo/`, the cross-site catalogue at `<repoLocale>/shared/`.
 */
export const toRemoteNamespace = (namespace: I18nNamespace): string =>
  namespace === "shared" ? "shared/shared" : `sekai-viewer-neo/${namespace}`;

const i18nRuntime = createRemoteI18nRuntime({
  baseUrl: getI18nBaseUrl(),
  fallbackLocale: "en",
  isBrowser: () => browser,
  normalizeLocale: normalizeUiLocale,
  toRemoteLocale: (locale) => toRepoLocale(normalizeUiLocale(locale))
});

// English always comes from the bundled source files; a visitor downloads only their language.
const loadRemoteMessages = (
  locale: string,
  namespace: I18nNamespace,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  if (toRepoLocale(normalizeUiLocale(locale)) === "en") {
    return Promise.resolve(localSourceMessagesByNamespace[namespace]);
  }
  return i18nRuntime.loadMessages(locale, toRemoteNamespace(namespace), fetcher);
};

const scopedI18nLoader = createScopedI18nLoader<I18nNamespace>({
  commonNamespace: "common",
  fallbackLocale: "en",
  localSourceMessagesByNamespace,
  loadRemoteMessages,
  normalizeLocale: normalizeUiLocale,
  toRemoteLocale: (locale) => toRepoLocale(normalizeUiLocale(locale))
});

export const loadI18nMessageBundle = (
  locale: string,
  namespaces: readonly I18nNamespace[],
  fetcher?: I18nFetcher
): Promise<I18nMessages> => scopedI18nLoader.loadMessageBundle(locale, namespaces, fetcher);

/** The bundled English of `namespaces`. */
export const getLocalI18nMessages = (namespaces: readonly I18nNamespace[]): I18nMessages =>
  namespaces.reduce<I18nMessages>(
    (messages, namespace) => ({ ...messages, ...localSourceMessagesByNamespace[namespace] }),
    {}
  );

const englishMessages = getLocalI18nMessages(neoI18nNamespaces);

/** Key lookup (`t`) and ICU formatting (`f`) for one locale's messages, and that locale. */
export type NeoText = {
  readonly t: I18nTranslator;
  readonly f: I18nFormatter;
  readonly locale: string;
};

export const createNeoText = (locale: string, messages: I18nMessages): NeoText => {
  const t = i18nRuntime.createPureTranslator(locale, messages);
  return { t, f: createI18nFormatter(locale, t, englishMessages), locale };
};
