import { _, addMessages, init, isLoading, locale as svelteLocale } from "svelte-i18n";
import { derived, get, writable } from "svelte/store";

export {
  createI18nFormatter,
  formatMessage,
  resolveFormatLocale,
  type I18nFormatter,
  type I18nMessageValues
} from "./format-message.js";

export type I18nMessages = Record<string, string>;
export type I18nFetcher = (input: string, init?: RequestInit) => Promise<Response>;
export type I18nLocaleResolver = (localeValue: string) => string;
export type I18nTranslator = (key: string, fallback?: string) => string;
export type I18nRequestToken = { readonly version: number; readonly isCurrent: () => boolean };

export const supportedUiLocales = [
  "ar",
  "ca-ES",
  "cs",
  "de",
  "en",
  "es",
  "es-419",
  "es-MX",
  "fr",
  "he-IL",
  "id",
  "it",
  "ja-JP",
  "ko-KR",
  "ms",
  "nl",
  "pl",
  "pt-BR",
  "pt",
  "ro",
  "ru",
  "sk-SK",
  "th",
  "tr",
  "uk",
  "vi-VN",
  "yue",
  "zh-CN",
  "zh-TW"
] as const;

export type SupportedUiLocale = (typeof supportedUiLocales)[number];

export const DEFAULT_UI_LOCALE: SupportedUiLocale = "en";

const repoLocaleOverrides: Partial<Record<SupportedUiLocale, string>> = {
  "ja-JP": "ja",
  "ko-KR": "ko"
};

export const repoLocaleByUiLocale = Object.fromEntries(
  supportedUiLocales.map((locale) => [locale, repoLocaleOverrides[locale] ?? locale])
) as Record<SupportedUiLocale, string>;

const supportedUiLocaleByCaseInsensitiveCode = new Map<string, SupportedUiLocale>(
  supportedUiLocales.map((locale) => [locale.toLowerCase(), locale])
);

const supportedUiLocaleByLanguage = new Map<string, SupportedUiLocale>();
for (const locale of supportedUiLocales) {
  const [language] = locale.toLowerCase().split("-");
  if (language && !supportedUiLocaleByLanguage.has(language)) {
    supportedUiLocaleByLanguage.set(language, locale);
  }
}

const legacyUiLocaleAliases = new Map<string, SupportedUiLocale>([
  ["ja", "ja-JP"],
  ["ko", "ko-KR"],
  ["zh", "zh-CN"]
]);

const rtlUiLocales = new Set<SupportedUiLocale>(["ar", "he-IL"]);

/**
 * The stored-preference reading of `normalizeUiLocale`, with `null` for a value
 * it does not recognize.
 */
export const findStoredUiLocale = (value: string | null | undefined): SupportedUiLocale | null => {
  const normalizedValue = value?.trim().replaceAll("_", "-").toLowerCase();
  if (!normalizedValue) return null;

  const exactLocale = supportedUiLocaleByCaseInsensitiveCode.get(normalizedValue);
  if (exactLocale) return exactLocale;

  const language = normalizedValue.split("-")[0];
  if (!language) return null;

  return (
    legacyUiLocaleAliases.get(normalizedValue) ??
    legacyUiLocaleAliases.get(language) ??
    supportedUiLocaleByCaseInsensitiveCode.get(language) ??
    supportedUiLocaleByLanguage.get(language) ??
    null
  );
};

export const normalizeUiLocale = (
  value: string | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): SupportedUiLocale => findStoredUiLocale(value) ?? fallback;

// Regions whose Spanish speakers get the Latin American translation (es-419).
const latinAmericanSpanishRegions = new Set([
  "419",
  "ar",
  "bo",
  "cl",
  "co",
  "cr",
  "cu",
  "do",
  "ec",
  "sv",
  "gt",
  "hn",
  "ni",
  "pa",
  "py",
  "pe",
  "pr",
  "uy",
  "ve",
  "us"
]);
const traditionalChineseRegions = new Set(["tw", "hk", "mo"]);
// Deprecated ISO 639 codes that browsers and operating systems still send.
const deprecatedLanguageAliases = new Map([
  ["iw", "he"],
  ["in", "id"]
]);

/**
 * Matches one BCP 47 language tag (for example a `navigator.languages` entry or
 * an `Accept-Language` range) to the closest supported UI locale, or `null`
 * when no supported locale speaks that language. Script and region decide the
 * Chinese, Spanish, and Portuguese variants; other languages match by their
 * primary language subtag.
 */
export const matchUiLocale = (tag: string | null | undefined): SupportedUiLocale | null => {
  const normalizedTag = tag?.trim().replaceAll("_", "-").toLowerCase();
  if (!normalizedTag) return null;

  const exactLocale = supportedUiLocaleByCaseInsensitiveCode.get(normalizedTag);
  if (exactLocale) return exactLocale;

  const subtags = normalizedTag.split("-");
  const primary = subtags[0] ?? "";
  // Mandarin (cmn) reads like zh; the extlang form zh-yue is Cantonese.
  const language = primary === "cmn" ? "zh" : (deprecatedLanguageAliases.get(primary) ?? primary);
  if (!/^[a-z]{2,3}$/.test(language)) return null;
  if (language === "zh" && subtags[1] === "yue") {
    return supportedUiLocaleByCaseInsensitiveCode.get("yue") ?? null;
  }

  // language[-extlang][-script][-region]; later subtags do not affect the match.
  let index = 1;
  if (/^[a-z]{3}$/.test(subtags[index] ?? "")) index += 1;
  const script = /^[a-z]{4}$/.test(subtags[index] ?? "") ? subtags[index++] : undefined;
  const region = /^(?:[a-z]{2}|\d{3})$/.test(subtags[index] ?? "") ? subtags[index] : undefined;

  switch (language) {
    case "zh":
      return script === "hant" ||
        (script === undefined && region !== undefined && traditionalChineseRegions.has(region))
        ? "zh-TW"
        : "zh-CN";
    case "es":
      if (region === "mx") return "es-MX";
      return region !== undefined && latinAmericanSpanishRegions.has(region) ? "es-419" : "es";
    case "pt":
      return region === "br" ? "pt-BR" : "pt";
    default:
      return (
        supportedUiLocaleByCaseInsensitiveCode.get(language) ??
        supportedUiLocaleByLanguage.get(language) ??
        null
      );
  }
};

const ACCEPT_LANGUAGE_QUALITY = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

/**
 * Picks the UI locale for an `Accept-Language` header: the first supported
 * match in preference order (by q-value, then header order). Ranges with
 * `q=0`, malformed entries, and the `*` wildcard are ignored; with no match the
 * result is `fallback`.
 */
export const resolveUiLocaleFromAcceptLanguage = (
  header: string | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): SupportedUiLocale => {
  if (!header) return fallback;

  const ranges: { tag: string; quality: number }[] = [];
  for (const entry of header.split(",")) {
    const [rawTag = "", ...parameters] = entry.split(";");
    const tag = rawTag.trim();
    if (!tag || tag === "*") continue;

    let quality = 1;
    let malformed = false;
    for (const parameter of parameters) {
      const [name = "", value = ""] = parameter.split("=").map((part) => part.trim());
      if (name.toLowerCase() !== "q") continue;
      if (!ACCEPT_LANGUAGE_QUALITY.test(value)) malformed = true;
      else quality = Number(value);
    }
    if (!malformed && quality > 0) ranges.push({ tag, quality });
  }

  // Array#sort is stable, so equal q-values keep their header order.
  ranges.sort((left, right) => right.quality - left.quality);
  for (const { tag } of ranges) {
    const locale = matchUiLocale(tag);
    if (locale) return locale;
  }
  return fallback;
};

export type RequestUiLocale = {
  readonly locale: SupportedUiLocale;
  /** True when no saved preference decided, so the response depends on `Accept-Language`. */
  readonly fromAcceptLanguage: boolean;
};

/**
 * Resolves a request's UI locale: a recognized saved preference (the locale
 * cookie, read exactly like `normalizeUiLocale`) always wins; otherwise the
 * `Accept-Language` header decides, then `fallback`.
 */
export const resolveRequestUiLocale = (
  savedLocale: string | null | undefined,
  acceptLanguageHeader: string | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): RequestUiLocale => {
  const saved = findStoredUiLocale(savedLocale);
  return saved
    ? { locale: saved, fromAcceptLanguage: false }
    : {
        locale: resolveUiLocaleFromAcceptLanguage(acceptLanguageHeader, fallback),
        fromAcceptLanguage: true
      };
};

/** The parts of a server request the UI locale is read from. */
export type UiLocaleRequest = {
  cookies: { get: (name: string) => string | undefined };
  request?: { headers: Pick<Headers, "get"> };
};

/**
 * Builds a site's request-locale reader: the saved locale cookie wins; without a
 * recognized cookie, the browser's `Accept-Language` decides (first visit), then
 * the fallback. Detection never writes the cookie. With several cookie names,
 * the first one holding a recognized locale wins, so a shared cookie can take
 * precedence over a site's legacy cookie.
 */
export const createRequestUiLocaleReader = (
  cookieNames: string | readonly string[],
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
) => {
  const names = typeof cookieNames === "string" ? [cookieNames] : cookieNames;
  return ({ cookies, request }: UiLocaleRequest): RequestUiLocale =>
    resolveRequestUiLocale(
      names.map((name) => cookies.get(name)).find((value) => findStoredUiLocale(value) !== null),
      request?.headers.get("accept-language"),
      fallback
    );
};

/**
 * Marks a page (HTML), page-data, or other localized response as
 * `Vary: Accept-Language` when its locale was detected from that header, so a
 * cache never serves one visitor's detected language to another. Other
 * responses are returned unchanged.
 */
export const varyOnDetectedUiLocale = (
  response: Response,
  {
    fromAcceptLanguage,
    isDataRequest = false,
    localized = false
  }: {
    fromAcceptLanguage: boolean;
    isDataRequest?: boolean;
    /** The body depends on the locale whatever its type, such as a localized JSON endpoint. */
    localized?: boolean;
  }
): Response => {
  if (
    fromAcceptLanguage &&
    (localized || isDataRequest || response.headers.get("content-type")?.startsWith("text/html"))
  ) {
    response.headers.append("vary", "Accept-Language");
  }
  return response;
};

export type SuggestUiLocalesOptions = {
  exclude?: readonly string[];
  limit?: number;
};

/**
 * Supported locales for a list of preferred language tags such as
 * `navigator.languages`, in order and without duplicates.
 */
export const suggestUiLocales = (
  preferredTags: readonly string[],
  { exclude = [], limit = 3 }: SuggestUiLocalesOptions = {}
): SupportedUiLocale[] => {
  const suggestions: SupportedUiLocale[] = [];
  for (const tag of preferredTags) {
    if (suggestions.length >= limit) break;
    const locale = matchUiLocale(tag);
    if (locale && !exclude.includes(locale) && !suggestions.includes(locale)) {
      suggestions.push(locale);
    }
  }
  return suggestions;
};

export type UiLocaleDirection = "ltr" | "rtl";

export const getUiLocaleDirection = (localeValue: string): UiLocaleDirection =>
  rtlUiLocales.has(normalizeUiLocale(localeValue)) ? "rtl" : "ltr";

/** Native display name of every shared UI locale, for language selectors. */
export const uiLocaleNameByCode: Record<SupportedUiLocale, string> = {
  ar: "العربية",
  "ca-ES": "Català",
  cs: "Čeština",
  de: "Deutsch",
  en: "English",
  es: "Español",
  "es-419": "Español (Latinoamérica)",
  "es-MX": "Español (México)",
  fr: "Français",
  "he-IL": "עברית",
  id: "Bahasa Indonesia",
  it: "Italiano",
  "ja-JP": "日本語",
  "ko-KR": "한국어",
  ms: "Bahasa Melayu",
  nl: "Nederlands",
  pl: "Polski",
  "pt-BR": "Português (Brasil)",
  pt: "Português",
  ro: "Română",
  ru: "Русский",
  "sk-SK": "Slovenčina",
  th: "ไทย",
  tr: "Türkçe",
  uk: "Українська",
  "vi-VN": "Tiếng Việt",
  yue: "粵語",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文"
};

// English names in `supportedUiLocales` order.
const uiLocaleEnglishNames = [
  "Arabic",
  "Catalan",
  "Czech",
  "German",
  "English",
  "Spanish",
  "Spanish (Latin America)",
  "Spanish (Mexico)",
  "French",
  "Hebrew",
  "Indonesian",
  "Italian",
  "Japanese",
  "Korean",
  "Malay",
  "Dutch",
  "Polish",
  "Portuguese (Brazil)",
  "Portuguese",
  "Romanian",
  "Russian",
  "Slovak",
  "Thai",
  "Turkish",
  "Ukrainian",
  "Vietnamese",
  "Cantonese",
  "Chinese (Simplified)",
  "Chinese (Traditional)"
] as const;

/** English display name of every shared UI locale, so a language can be found by its English name. */
export const uiLocaleEnglishNameByCode = Object.fromEntries(
  supportedUiLocales.map((code, index) => [code, uiLocaleEnglishNames[index]])
) as Record<SupportedUiLocale, string>;

// Case- and diacritic-insensitive form for language search ("espanol" finds "Español").
const foldLanguageSearchText = (value: string): string =>
  value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("_", "-");

/**
 * Names of every supported locale in `displayLocale` (for example the current UI
 * language), so a language can also be found by its local name. Empty when the
 * runtime cannot name languages in that locale.
 */
export const getUiLocaleDisplayNames = (
  displayLocale: string
): Partial<Record<SupportedUiLocale, string>> => {
  try {
    const displayNames = new Intl.DisplayNames([displayLocale], {
      type: "language",
      fallback: "none"
    });
    return Object.fromEntries(
      supportedUiLocales.flatMap((locale) => {
        const name = displayNames.of(locale);
        return name ? [[locale, name]] : [];
      })
    );
  } catch {
    return {};
  }
};

// ISO 3166 country or region codes a language can also be found by ("jp" finds 日本語).
// Matched only as a whole code and ranked right after an exact locale code, so a region
// subtag that the code already contains ("pt-BR" and "br") is listed to rank that locale
// first. A code equal to the whole locale code ("es", "de") needs no entry: the exact
// locale code match already ranks it first. A locale without an entry is still found by
// name and code.
const uiLocaleRegionCodes: Partial<Record<SupportedUiLocale, readonly string[]>> = {
  // A representative pick: Arabic is spoken in many countries.
  ar: ["sa"],
  cs: ["cz"],
  en: ["us", "gb"],
  "es-MX": ["mx"],
  "he-IL": ["il"],
  "ja-JP": ["jp"],
  "ko-KR": ["kr"],
  ms: ["my"],
  "pt-BR": ["br"],
  "sk-SK": ["sk"],
  uk: ["ua"],
  "vi-VN": ["vn"],
  yue: ["hk"],
  "zh-CN": ["cn"],
  "zh-TW": ["tw"]
};

export type FilterUiLocalesOptions = {
  /** Extra names per locale, for example the language names in the current UI language. */
  displayNames?: Partial<Record<SupportedUiLocale, string>>;
};

/**
 * Supported locales whose native name, English name, code, or extra display
 * name contains `query`, ignoring case and diacritics, or whose country or
 * region code equals it (`"br"` finds Português (Brasil)). An empty query
 * returns every locale in registry order. Otherwise exact matches come first:
 * the locale whose code equals the query, then locales whose country or region
 * code equals it, then the substring matches, each in registry order.
 */
export const filterUiLocales = (
  query: string,
  { displayNames = {} }: FilterUiLocalesOptions = {}
): SupportedUiLocale[] => {
  const needle = foldLanguageSearchText(query.trim());
  if (!needle) return [...supportedUiLocales];

  const rank = (locale: SupportedUiLocale): number | null => {
    if (foldLanguageSearchText(locale) === needle) return 0;
    if (uiLocaleRegionCodes[locale]?.includes(needle)) return 1;
    const names = [
      uiLocaleNameByCode[locale],
      uiLocaleEnglishNameByCode[locale],
      locale,
      displayNames[locale]
    ];
    return names.some(
      (name) => typeof name === "string" && foldLanguageSearchText(name).includes(needle)
    )
      ? 2
      : null;
  };

  return supportedUiLocales
    .flatMap((locale) => {
      const localeRank = rank(locale);
      return localeRank === null ? [] : [{ locale, rank: localeRank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ locale }) => locale);
};

const ROOT_HTML_OPEN_TAG = /<html\b(?:[^>"']|"[^"]*"|'[^']*')*>/i;

const setRootHtmlAttribute = (tag: string, name: "lang" | "dir", value: string): string => {
  const attributePattern = new RegExp(
    String.raw`\s+${name}(?=\s|=|/?>)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?`,
    "i"
  );
  const replacement = ` ${name}="${value}"`;

  return attributePattern.test(tag)
    ? tag.replace(attributePattern, replacement)
    : tag.replace(/>$/, `${replacement}>`);
};

export type RootHtmlChunkTransform = (input: { html: string; done: boolean }) => string;

/**
 * Creates a stateful SvelteKit `transformPageChunk` that sets `lang` and `dir`
 * on the root `<html>` tag for `localeValue`. Chunks are buffered until the root
 * tag is complete; every later chunk passes through unchanged. If no root tag
 * arrives by the final chunk, the buffered HTML is returned untouched.
 */
export const createRootHtmlLocaleTransform = (localeValue: string): RootHtmlChunkTransform => {
  const direction = getUiLocaleDirection(localeValue);
  let bufferedHtml = "";
  let rootTagHandled = false;

  return ({ html, done }) => {
    if (rootTagHandled) return html;

    const combinedHtml = bufferedHtml + html;
    const rootTagMatch = ROOT_HTML_OPEN_TAG.exec(combinedHtml);
    if (!rootTagMatch) {
      if (done) {
        rootTagHandled = true;
        bufferedHtml = "";
        return combinedHtml;
      }

      bufferedHtml = combinedHtml;
      return "";
    }

    rootTagHandled = true;
    bufferedHtml = "";
    const rootTag = rootTagMatch[0];
    const start = rootTagMatch.index;
    const localizedRootTag = setRootHtmlAttribute(
      setRootHtmlAttribute(rootTag, "lang", localeValue),
      "dir",
      direction
    );
    return `${combinedHtml.slice(0, start)}${localizedRootTag}${combinedHtml.slice(start + rootTag.length)}`;
  };
};

export const resolveI18nMessageBundle = async (
  loadBundle: () => Promise<I18nMessages>,
  fallbackMessages: I18nMessages,
  timeoutMs = 2_500
): Promise<I18nMessages> => {
  try {
    const bundle = loadBundle();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error("i18n bundle deadline exceeded")), timeoutMs);
      if (
        typeof timeout === "object" &&
        timeout !== null &&
        "unref" in timeout &&
        typeof (timeout as { unref?: unknown }).unref === "function"
      ) {
        (timeout as { unref: () => void }).unref();
      }
    });

    try {
      return await Promise.race([bundle, deadline]);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  } catch {
    return fallbackMessages;
  }
};

export interface RemoteI18nRuntimeOptions {
  baseUrl: string;
  fallbackLocale: string;
  toRemoteLocale: I18nLocaleResolver;
  normalizeLocale: I18nLocaleResolver;
  isBrowser?: () => boolean;
  messageLoadTimeoutMs?: number;
}

export interface ScopedI18nLoaderOptions<Namespace extends string> {
  fallbackLocale: string;
  localSourceMessagesByNamespace: Record<Namespace, I18nMessages>;
  legacyCommonCompatNamespaces?: ReadonlySet<Namespace>;
  commonNamespace: Namespace;
  /**
   * Namespaces whose bundled English `mergeCommonMessages` always merges beneath the given
   * messages, in order. Defaults to `[commonNamespace]`.
   */
  alwaysMergedNamespaces?: readonly Namespace[];
  loadRemoteMessages: (
    localeValue: string,
    namespace: Namespace,
    fetcher?: I18nFetcher
  ) => Promise<I18nMessages>;
  normalizeLocale: I18nLocaleResolver;
  toRemoteLocale: I18nLocaleResolver;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const normalizeMessages = (payload: unknown): I18nMessages => {
  if (!isRecord(payload)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(payload).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
};

const trimTrailingSlash = (value: string): string => value.trim().replace(/\/+$/, "");

export const createScopedI18nLoader = <Namespace extends string>(
  options: ScopedI18nLoaderOptions<Namespace>
) => {
  const loadNamespaceMessagesWithFallback = async (
    localeValue: string,
    namespace: Namespace,
    fetcher?: I18nFetcher,
    primaryMessages?: I18nMessages
  ): Promise<I18nMessages> => {
    const locale = options.normalizeLocale(localeValue);
    const primaryRemoteLocale = options.toRemoteLocale(locale);
    const fallbackRemoteLocale = options.toRemoteLocale(options.fallbackLocale);

    const primaryMessagesPromise = primaryMessages
      ? Promise.resolve(primaryMessages)
      : options.loadRemoteMessages(locale, namespace, fetcher);

    const localSourceMessages = options.localSourceMessagesByNamespace[namespace];

    if (primaryRemoteLocale === fallbackRemoteLocale) {
      const messages = await primaryMessagesPromise;
      return {
        ...localSourceMessages,
        ...messages
      };
    }

    const [messages, fallbackMessages] = await Promise.all([
      primaryMessagesPromise,
      options.loadRemoteMessages(options.fallbackLocale, namespace, fetcher)
    ]);

    if (options.legacyCommonCompatNamespaces?.has(namespace)) {
      const [legacyMessages, fallbackLegacyMessages] = await Promise.all([
        options.loadRemoteMessages(locale, options.commonNamespace, fetcher),
        options.loadRemoteMessages(options.fallbackLocale, options.commonNamespace, fetcher)
      ]);

      return {
        ...localSourceMessages,
        ...fallbackLegacyMessages,
        ...fallbackMessages,
        ...legacyMessages,
        ...messages
      };
    }

    return {
      ...localSourceMessages,
      ...fallbackMessages,
      ...messages
    };
  };

  const loadMessages = (
    localeValue: string,
    namespace: Namespace,
    fetcher?: I18nFetcher
  ): Promise<I18nMessages> => loadNamespaceMessagesWithFallback(localeValue, namespace, fetcher);

  const loadMessageBundle = async (
    localeValue: string,
    namespaces: readonly Namespace[],
    fetcher?: I18nFetcher
  ): Promise<I18nMessages> => {
    const namespaceMessages = await Promise.all(
      namespaces.map((namespace) => loadMessages(localeValue, namespace, fetcher))
    );

    return namespaceMessages.reduce<I18nMessages>(
      (messages, nextMessages) => ({ ...messages, ...nextMessages }),
      {}
    );
  };

  const alwaysMergedNamespaces = options.alwaysMergedNamespaces ?? [options.commonNamespace];

  const mergeCommonMessages = (messages: I18nMessages): I18nMessages =>
    Object.assign(
      {},
      ...alwaysMergedNamespaces.map(
        (namespace) => options.localSourceMessagesByNamespace[namespace]
      ),
      messages
    );

  return {
    loadMessageBundle,
    loadMessages,
    mergeCommonMessages
  };
};

export const createRemoteI18nRuntime = (options: RemoteI18nRuntimeOptions) => {
  const messageCache = new Map<string, Promise<I18nMessages>>();
  const localeLoadingCount = writable(0);
  let initialized = false;
  let requestVersion = 0;
  const messageLoadTimeoutMs = options.messageLoadTimeoutMs ?? 2_500;

  const isLocaleLoading = derived(
    [localeLoadingCount, isLoading],
    ([count, loading]) => count > 0 || loading
  );

  const getBaseUrl = (): string => trimTrailingSlash(options.baseUrl);

  const setupI18n = (localeValue: string): void => {
    if (initialized) return;
    initialized = true;

    init({
      fallbackLocale: options.fallbackLocale,
      handleMissingMessage: ({ id, defaultValue }) => defaultValue ?? id,
      initialLocale: options.toRemoteLocale(options.normalizeLocale(localeValue))
    });
  };

  const loadMessages = (
    localeValue: string,
    namespace: string,
    fetcher: I18nFetcher = (input, init) => fetch(input, init)
  ): Promise<I18nMessages> => {
    const locale = options.normalizeLocale(localeValue);
    const remoteLocale = options.toRemoteLocale(locale);
    const cacheKey = `${remoteLocale}:${namespace}`;
    const cached = messageCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const controller = typeof AbortController === "undefined" ? undefined : new AbortController();
    const request = async (): Promise<I18nMessages> => {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const fetchMessages = fetcher(`${getBaseUrl()}/${remoteLocale}/${namespace}.json`, {
        signal: controller?.signal
      })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load ${remoteLocale}/${namespace}.json: ${response.status}`);
          }

          return response.json() as Promise<unknown>;
        })
        .then(normalizeMessages);

      try {
        if (messageLoadTimeoutMs <= 0) return await fetchMessages;
        const deadline = new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error(`Timed out loading ${remoteLocale}/${namespace}.json`)),
            messageLoadTimeoutMs
          );
          if (
            typeof timeout === "object" &&
            timeout !== null &&
            "unref" in timeout &&
            typeof (timeout as { unref?: unknown }).unref === "function"
          ) {
            (timeout as { unref: () => void }).unref();
          }
        });
        return await Promise.race([fetchMessages, deadline]);
      } catch (error) {
        controller?.abort();
        throw error;
      } finally {
        if (timeout !== undefined) clearTimeout(timeout);
      }
    };

    const promise = request().catch(() => {
      if (messageCache.get(cacheKey) === promise) messageCache.delete(cacheKey);
      return {};
    });

    messageCache.set(cacheKey, promise);
    return promise;
  };

  const addLocaleMessages = (localeValue: string, messages: I18nMessages): string => {
    const locale = options.normalizeLocale(localeValue);
    setupI18n(locale);
    addMessages(options.toRemoteLocale(locale), messages);
    return locale;
  };

  const createTranslator = (localeValue: string, messages: I18nMessages): I18nTranslator => {
    const locale = addLocaleMessages(localeValue, messages);
    const remoteLocale = options.toRemoteLocale(locale);
    const translateFn = get(_);

    return (key: string, fallback = key): string => {
      const value = translateFn(key, { default: fallback, locale: remoteLocale });
      return typeof value === "string" ? value : fallback;
    };
  };

  // Rendering translators must be side-effect free: SSR and page-local fallback
  // rendering must never register a partial catalog in the global svelte-i18n store.
  const createPureTranslator =
    (_localeValue: string, messages: I18nMessages): I18nTranslator =>
    (key: string, fallback = key): string =>
      messages[key] ?? fallback;

  const setLocale = async (
    localeValue: string,
    messages?: I18nMessages,
    isCurrent?: () => boolean
  ): Promise<string> => {
    const locale = options.normalizeLocale(localeValue);
    setupI18n(locale);
    const isBrowser = options.isBrowser?.() ?? typeof window !== "undefined";
    if (!isBrowser) {
      return locale;
    }

    localeLoadingCount.update((n) => n + 1);
    try {
      const resolvedMessages = messages ?? (await loadMessages(locale, "common"));
      const remoteLocale = options.toRemoteLocale(locale);
      if (isCurrent && !isCurrent()) return locale;
      addLocaleMessages(locale, resolvedMessages);
      if (isCurrent && !isCurrent()) return locale;
      if (get(svelteLocale) !== remoteLocale) {
        if (isCurrent && !isCurrent()) return locale;
        svelteLocale.set(remoteLocale);
      }
    } finally {
      localeLoadingCount.update((n) => Math.max(0, n - 1));
    }

    return locale;
  };

  const requestLocale = (): I18nRequestToken => {
    const version = ++requestVersion;
    return { version, isCurrent: () => version === requestVersion };
  };

  const translate = (localeValue: string, key: string, fallback?: string): string => {
    const locale = options.normalizeLocale(localeValue);
    setupI18n(locale);
    const translateFn = get(_);
    const fallbackValue = fallback ?? key;
    const value = translateFn(key, {
      default: fallbackValue,
      locale: options.toRemoteLocale(locale)
    });
    return typeof value === "string" ? value : fallbackValue;
  };

  const getServerText = async (
    localeValue: string,
    namespace: string,
    key: string,
    fetcher: I18nFetcher = (input, init) => fetch(input, init)
  ): Promise<string> => {
    const messages = await loadMessages(localeValue, namespace, fetcher);
    return createTranslator(localeValue, messages)(key);
  };

  return {
    createTranslator,
    createPureTranslator,
    getServerText,
    isLocaleLoading,
    loadMessages,
    setLocale,
    requestLocale,
    translate
  };
};
