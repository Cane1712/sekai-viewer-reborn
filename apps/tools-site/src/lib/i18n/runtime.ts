import { browser, dev } from "$app/env";
import { PUBLIC_SEKAI_I18N_BASE_URL } from "$app/env/public";
import {
  createRemoteI18nRuntime,
  createScopedI18nLoader,
  type I18nFetcher,
  type I18nMessages,
  type I18nTranslator
} from "@platform/i18n-runtime";
import commonSourceMessages from "@platform/i18n-source/tools-site/common.json";
import musicRecommenderSourceMessages from "@platform/i18n-source/tools-site/music-recommender.json";
import serverSourceMessages from "@platform/i18n-source/tools-site/server.json";
import trackerSourceMessages from "@platform/i18n-source/tools-site/tracker.json";
import sharedSourceMessages from "@platform/i18n-source/shared/shared.json";
import { repoLocaleByUiLocale, type SupportedUiLocale } from "#lib/i18n/config.js";
import { normalizeUiLocale } from "#lib/i18n/region.js";

export const toolsSiteI18nNamespaces = [
  "shared",
  "common",
  "server",
  "tracker",
  "music-recommender"
] as const;

export type I18nNamespace = (typeof toolsSiteI18nNamespaces)[number];
export type ToolsSiteTranslator = I18nTranslator;

const DEFAULT_SEKAI_I18N_BASE_URL = "https://sekai-world.github.io/sekai-i18n-reborn";
const localSourceMessagesByNamespace: Record<I18nNamespace, I18nMessages> = {
  shared: sharedSourceMessages,
  common: commonSourceMessages,
  server: serverSourceMessages,
  tracker: trackerSourceMessages,
  "music-recommender": musicRecommenderSourceMessages
};

const toRepoLocale = (locale: SupportedUiLocale): string => repoLocaleByUiLocale[locale] ?? "en";

const removeTrailingSlashes = (value: string): string => {
  let normalized = value;
  while (normalized.endsWith("/")) normalized = normalized.slice(0, -1);
  return normalized;
};

const getI18nBaseUrl = (): string =>
  removeTrailingSlashes(PUBLIC_SEKAI_I18N_BASE_URL?.trim() || DEFAULT_SEKAI_I18N_BASE_URL);

const i18nRuntime = createRemoteI18nRuntime({
  baseUrl: getI18nBaseUrl(),
  fallbackLocale: "en",
  isBrowser: () => browser,
  normalizeLocale: normalizeUiLocale,
  toRemoteLocale: (locale) => toRepoLocale(normalizeUiLocale(locale))
});

/**
 * tools-site dictionaries live under `<repoLocale>/tools-site/` because every
 * site owns a `common` namespace; the cross-site catalogue lives at
 * `<repoLocale>/shared/shared.json`. In dev, English resolves from the local
 * source files so source edits show up without waiting for a dictionary sync.
 */
const loadRemoteMessages = (
  locale: string,
  namespace: I18nNamespace,
  fetcher?: I18nFetcher
): Promise<I18nMessages> => {
  if (dev && toRepoLocale(normalizeUiLocale(locale)) === "en") {
    return Promise.resolve(localSourceMessagesByNamespace[namespace]);
  }
  const remoteNamespace = namespace === "shared" ? "shared/shared" : `tools-site/${namespace}`;
  return i18nRuntime.loadMessages(locale, remoteNamespace, fetcher);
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

export const createI18nTranslator = (locale: string, messages: I18nMessages): ToolsSiteTranslator =>
  i18nRuntime.createPureTranslator(locale, messages);

/** The bundled English of `namespaces`, always on top of the shared catalogue. */
export const getLocalI18nMessages = (namespaces: readonly I18nNamespace[]): I18nMessages =>
  ["shared" as const, ...namespaces].reduce<I18nMessages>(
    (messages, namespace) => ({ ...messages, ...localSourceMessagesByNamespace[namespace] }),
    {}
  );
