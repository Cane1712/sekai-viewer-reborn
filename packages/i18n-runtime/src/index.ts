import { _, addMessages, init, isLoading, locale as svelteLocale } from "svelte-i18n";
import { derived, get, writable } from "svelte/store";
import { trimTrailingSlash } from "./head-script.js";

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

export * from "./ui-locale.js";
export {
  createUiLocaleHeadScript,
  createUiLocaleHeadScriptTransform,
  I18N_PENDING_ATTRIBUTE,
  I18N_PENDING_TIMEOUT_MS,
  UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER,
  type UiLocaleHeadScriptOptions
} from "./head-script.js";
export {
  activateUiLocale,
  getActivatedUiLocale,
  loadUiText,
  resolveI18nMessageBundle,
  resolveVisitorUiLocale,
  revealPendingUiText,
  type UiText
} from "./ui-text.js";

export interface RemoteI18nRuntimeOptions {
  baseUrl: string;
  fallbackLocale: string;
  toRemoteLocale: I18nLocaleResolver;
  normalizeLocale: I18nLocaleResolver;
  isBrowser?: () => boolean;
  /** How long a caller waits for a dictionary file before it gets `{}` instead. */
  messageLoadTimeoutMs?: number;
  /**
   * How long a dictionary file may keep downloading after callers stopped waiting. One that
   * arrives within it is cached and announced to `onLateI18nMessages` listeners.
   */
  messageDownloadLimitMs?: number;
}

const lateMessageListeners = new Set<() => void>();

/**
 * Runs `listener` whenever a dictionary file that missed its callers' deadline arrives and is
 * cached, so a site can re-run the load that fell back to English; returns the unsubscribe.
 */
export const onLateI18nMessages = (listener: () => void): (() => void) => {
  lateMessageListeners.add(listener);
  return () => {
    lateMessageListeners.delete(listener);
  };
};

/**
 * Tells the `onLateI18nMessages` listeners that messages which missed their callers' deadline
 * are now cached. The remote loader calls it for its dictionary files; a site that loads more
 * of its dictionary another way calls it when that part arrives late.
 */
export const announceLateI18nMessages = (): void => {
  for (const listener of lateMessageListeners) listener();
};

const unrefTimeout = (timeout: ReturnType<typeof setTimeout>): void => {
  if (
    typeof timeout === "object" &&
    timeout !== null &&
    "unref" in timeout &&
    typeof (timeout as { unref?: unknown }).unref === "function"
  ) {
    (timeout as { unref: () => void }).unref();
  }
};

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
  // A file's download, shared by every caller: its messages, or null once it failed (and left
  // `downloads`, so the next caller retries).
  type Download = { readonly messages: Promise<I18nMessages | null>; missedDeadline: boolean };
  const downloads = new Map<string, Download>();
  // The wait of the callers of a file still downloading, so concurrent callers share it.
  const waits = new Map<string, Promise<I18nMessages>>();
  const localeLoadingCount = writable(0);
  let initialized = false;
  let requestVersion = 0;
  const messageLoadTimeoutMs = options.messageLoadTimeoutMs ?? 2_500;
  const messageDownloadLimitMs = options.messageDownloadLimitMs ?? 15_000;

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

  const startDownload = (
    cacheKey: string,
    remoteLocale: string,
    namespace: string,
    fetcher: I18nFetcher
  ): Download => {
    const controller = typeof AbortController === "undefined" ? undefined : new AbortController();
    let limit: ReturnType<typeof setTimeout> | undefined;
    let request: Promise<Response>;
    try {
      request = fetcher(`${getBaseUrl()}/${remoteLocale}/${namespace}.json`, {
        signal: controller?.signal
      });
    } catch (error: unknown) {
      // A fetcher that throws fails like any other request.
      request = Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    const fetchMessages = request
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load ${remoteLocale}/${namespace}.json: ${response.status}`);
        }

        return response.json() as Promise<unknown>;
      })
      .then(normalizeMessages);
    const limited =
      messageDownloadLimitMs <= 0
        ? fetchMessages
        : Promise.race([
            fetchMessages,
            new Promise<never>((_, reject) => {
              limit = setTimeout(
                () => reject(new Error(`Timed out loading ${remoteLocale}/${namespace}.json`)),
                messageDownloadLimitMs
              );
              unrefTimeout(limit);
            })
          ]);

    const download: Download = {
      missedDeadline: false,
      messages: limited.then(
        (messages) => messages,
        () => {
          controller?.abort();
          if (downloads.get(cacheKey) === download) downloads.delete(cacheKey);
          return null;
        }
      )
    };
    void download.messages.then((messages) => {
      if (limit !== undefined) clearTimeout(limit);
      // Announced once cached, so a listener that loads again gets these messages at once.
      if (messages !== null && download.missedDeadline) announceLateI18nMessages();
    });
    return download;
  };

  /** The download's messages, or `{}` on a failure or once `messageLoadTimeoutMs` passed. */
  const waitForDownload = (download: Download): Promise<I18nMessages> => {
    const messages = download.messages.then((loaded) => loaded ?? {});
    if (messageLoadTimeoutMs <= 0) return messages;

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<I18nMessages>((resolve) => {
      timeout = setTimeout(() => {
        download.missedDeadline = true;
        resolve({});
      }, messageLoadTimeoutMs);
      unrefTimeout(timeout);
    });
    return Promise.race([messages, deadline]).finally(() => clearTimeout(timeout));
  };

  const loadMessages = (
    localeValue: string,
    namespace: string,
    fetcher: I18nFetcher = (input, init) => fetch(input, init)
  ): Promise<I18nMessages> => {
    const locale = options.normalizeLocale(localeValue);
    const remoteLocale = options.toRemoteLocale(locale);
    const cacheKey = `${remoteLocale}:${namespace}`;
    const waiting = waits.get(cacheKey);
    if (waiting) {
      return waiting;
    }

    let download = downloads.get(cacheKey);
    if (!download) {
      download = startDownload(cacheKey, remoteLocale, namespace, fetcher);
      downloads.set(cacheKey, download);
    }

    // A file that misses the deadline keeps downloading (up to `messageDownloadLimitMs`):
    // callers get `{}` now, and the file once it arrives.
    const promise = waitForDownload(download);
    waits.set(cacheKey, promise);
    void promise.then(() => {
      if (waits.get(cacheKey) === promise) waits.delete(cacheKey);
    });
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
