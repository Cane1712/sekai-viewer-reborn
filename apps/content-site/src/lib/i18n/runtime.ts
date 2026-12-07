import { browser, dev } from "$app/env";
import { PUBLIC_SEKAI_I18N_BASE_URL } from "$app/env/public";
import {
  createScopedI18nLoader,
  createRemoteI18nRuntime,
  resolveI18nMessageBundle as resolveSharedI18nMessageBundle,
  type I18nFetcher,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import { localSourceMessagesByNamespace } from "./source-messages";
import { repoLocaleByUiLocale, type SupportedUiLocale } from "#lib/i18n/config.js";
import { normalizeUiLocale } from "#lib/i18n/region.js";

const toRepoLocale = (uiLocale: SupportedUiLocale): string =>
  repoLocaleByUiLocale[uiLocale] ?? "en";

export const contentSiteI18nNamespaces = [
  "shared",
  "common",
  "home",
  "card",
  "character",
  "event",
  "gacha",
  "music",
  "honor",
  "mission",
  "mysekai",
  "stamp",
  "comic",
  "costume",
  "error",
  "server",
  "virtual-live",
  "unit"
] as const;

export type I18nNamespace = (typeof contentSiteI18nNamespaces)[number];
export type ContentSiteTranslator = I18nTranslator;
export type ContentSiteServerMessageKey =
  | "homeEventDataUnavailable"
  | "homeEventDataRequestFailed"
  | "homeEventNoneRunning"
  | "eventUnavailableInCurrentRegion"
  | "failedToLoadEventData"
  | "cardUnavailableInCurrentRegion"
  | "failedToLoadCardData"
  | "gachaUnavailableInCurrentRegion"
  | "failedToLoadGachaData"
  | "musicUnavailableInCurrentRegion"
  | "failedToLoadMusicData"
  | "virtualLiveUnavailableInCurrentRegion"
  | "failedToLoadVirtualLiveData"
  | "discordEmbedOpen"
  | "discordEmbedTrained"
  | "discordEmbedBirthday"
  | "discordEmbedComposer"
  | "discordEmbedArranger"
  | "discordEmbedLyricist"
  | "discordEmbedFeaturing"
  | "discordEmbedTitleCards"
  | "discordEmbedTitleMusic"
  | "discordEmbedTitleEvents"
  | "discordEmbedAttrCool"
  | "discordEmbedAttrCute"
  | "discordEmbedAttrHappy"
  | "discordEmbedAttrMysterious"
  | "discordEmbedAttrPure"
  | "shared.game.eventType.marathon"
  | "shared.game.eventType.cheerfulCarnival"
  | "shared.game.eventType.worldLink";

const DEFAULT_SEKAI_I18N_BASE_URL = "https://sekai-world.github.io/sekai-i18n-reborn";
export const SERVER_I18N_BUNDLE_TIMEOUT_MS = 2_500;
const FALLBACK_UI_LOCALE: SupportedUiLocale = "en";
// The shared catalogue is loaded on every route, so its bundled English is always merged too.
const ALWAYS_MERGED_NAMESPACES = ["shared", "common"] as const satisfies readonly I18nNamespace[];
const LEGACY_COMMON_COMPAT_NAMESPACES = new Set<I18nNamespace>([
  "home",
  "card",
  "character",
  "event",
  "gacha",
  "music",
  "virtual-live",
  "error"
]);

const getI18nBaseUrl = (): string => {
  const value = PUBLIC_SEKAI_I18N_BASE_URL?.trim() || DEFAULT_SEKAI_I18N_BASE_URL;
  return value.replace(/\/+$/, "");
};

const i18nRuntime = createRemoteI18nRuntime({
  baseUrl: getI18nBaseUrl(),
  fallbackLocale: "en",
  isBrowser: () => browser,
  normalizeLocale: (localeValue) => normalizeUiLocale(localeValue),
  toRemoteLocale: (localeValue) => toRepoLocale(normalizeUiLocale(localeValue))
});

/**
 * In dev, English resolves from the local source files instead of the remote
 * dictionary so source edits show up without waiting for a dictionary sync.
 * The shared catalogue lives at `<repoLocale>/shared/shared.json`.
 */
const loadRemoteMessagesWithDevLocalEnglish = (
  localeValue: string,
  namespace: I18nNamespace,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  if (dev && toRepoLocale(normalizeUiLocale(localeValue)) === "en") {
    return Promise.resolve(localSourceMessagesByNamespace[namespace] ?? {});
  }
  return i18nRuntime.loadMessages(
    localeValue,
    namespace === "shared" ? "shared/shared" : namespace,
    fetcher
  );
};

export const isLocaleLoading = i18nRuntime.isLocaleLoading;

const scopedI18nLoader = createScopedI18nLoader<I18nNamespace>({
  alwaysMergedNamespaces: ALWAYS_MERGED_NAMESPACES,
  commonNamespace: "common",
  fallbackLocale: FALLBACK_UI_LOCALE,
  legacyCommonCompatNamespaces: LEGACY_COMMON_COMPAT_NAMESPACES,
  localSourceMessagesByNamespace,
  loadRemoteMessages: loadRemoteMessagesWithDevLocalEnglish,
  normalizeLocale: (localeValue) => normalizeUiLocale(localeValue),
  toRemoteLocale: (localeValue) => toRepoLocale(normalizeUiLocale(localeValue))
});

export const loadI18nMessages = (
  localeValue: string,
  namespace: I18nNamespace,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => scopedI18nLoader.loadMessages(localeValue, namespace, fetcher);

export const loadI18nMessageBundle = (
  localeValue: string,
  namespaces: readonly I18nNamespace[],
  fetcher?: I18nFetcher
): Promise<I18nMessages> => scopedI18nLoader.loadMessageBundle(localeValue, namespaces, fetcher);

/** Resolves a server bundle within a bounded SSR/navigation budget. */
export const resolveI18nMessageBundle = async (
  loadBundle: () => Promise<I18nMessages>,
  namespaces: readonly I18nNamespace[],
  timeoutMs = SERVER_I18N_BUNDLE_TIMEOUT_MS
): Promise<I18nMessages> => {
  return resolveSharedI18nMessageBundle(loadBundle, getLocalI18nMessages(namespaces), timeoutMs);
};

export const resolveStreamingMessages = (
  messagesOrPromise: I18nMessages | Promise<I18nMessages>,
  namespaces: readonly I18nNamespace[]
): I18nMessages => {
  if (
    messagesOrPromise &&
    typeof (messagesOrPromise as PromiseLike<I18nMessages>).then === "function"
  ) {
    return getLocalI18nMessages(namespaces);
  }
  return messagesOrPromise as I18nMessages;
};

/** The bundled English of `namespaces`, always on top of the shared catalogue. */
export const getLocalI18nMessages = (namespaces: readonly I18nNamespace[]): I18nMessages =>
  ["shared" as const, ...namespaces].reduce<I18nMessages>(
    (messages, namespace) => ({ ...messages, ...localSourceMessagesByNamespace[namespace] }),
    {}
  );
export const createI18nTranslator = (
  localeValue: string,
  messages: I18nMessages
): ContentSiteTranslator => i18nRuntime.createPureTranslator(localeValue, messages);
export const requestI18nLocale = (): ReturnType<typeof i18nRuntime.requestLocale> =>
  i18nRuntime.requestLocale();

export const getServerI18nText = async (
  localeValue: string,
  key: ContentSiteServerMessageKey,
  fetcher?: I18nFetcher
): Promise<string> => {
  const messages = await scopedI18nLoader.loadMessageBundle(
    localeValue,
    ["shared", "server"],
    fetcher
  );
  return messages[key] ?? key;
};

export const setI18nLocale = (
  localeValue: string,
  messages?: I18nMessages,
  requestToken?: ReturnType<typeof i18nRuntime.requestLocale>
): Promise<SupportedUiLocale> =>
  Promise.resolve(
    messages ?? scopedI18nLoader.loadMessageBundle(localeValue, ALWAYS_MERGED_NAMESPACES)
  )
    .then((resolvedMessages) =>
      i18nRuntime.setLocale(
        localeValue,
        scopedI18nLoader.mergeCommonMessages(resolvedMessages),
        requestToken?.isCurrent
      )
    )
    .then((locale) => normalizeUiLocale(locale));

export const tCommon = (localeValue: string, key: string, fallback?: string): string =>
  createI18nTranslator(localeValue, scopedI18nLoader.mergeCommonMessages({}))(key, fallback);
