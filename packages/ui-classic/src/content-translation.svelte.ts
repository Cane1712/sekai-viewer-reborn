// Pages render the same for every visitor (no load reads a cookie or `Accept-Language`), so
// translated content names are filled in by the browser after hydration. Per key the sources are:
// the extra names file's `first`, the visitor's community file, the extra names file's `last`,
// then the Japanese community file. A name shows once all of them settle, so it never switches
// source. Each app makes one instance with its own environment; nothing is shared between apps.
import {
  CONTENT_TRANS_MODE_STORAGE_KEY,
  CONTENT_TRANSLATION_BASE_URL,
  CONTENT_TRANSLATION_FALLBACK_LANGUAGE,
  DEFAULT_CONTENT_TRANS_MODE,
  NO_EXTRA_CONTENT_NAMES,
  composeCharacterName,
  contentTransText,
  contentTranslationLanguage,
  distinctTranslation,
  extraContentNamesUrl,
  isContentTranslationFile,
  parseContentTransMode,
  parseExtraContentNames,
  readTranslationKey,
  splitContentKey,
  type ContentTransMode,
  type ContentTranslationFile,
  type ExtraContentNames
} from "./content-translation.js";

export type ContentTranslationOptions = {
  /** The fetch the sources load with; `null` loads nothing. */
  fetcher: typeof fetch | null;
  /** The extra names source (`PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL`); unset or empty asks none. */
  extraNamesBaseUrl: () => string | null | undefined;
  /** The visitor's UI locale; English while it is unset or empty. */
  uiLocale: () => string | null | undefined;
  /** The cookie the mode is shared in: its raw value, and a write of the chosen mode. */
  modeCookie: {
    read: () => string | null | undefined;
    write: (mode: ContentTransMode) => void;
  };
};

/** How long one request to a community or extra names file may take. */
const FETCH_TIMEOUT_MS = 8_000;

const isBrowser = (): boolean => typeof window !== "undefined";

/** One community namespace file: a 404 is an empty namespace, any other failure `null`. */
const fetchContentTranslationFile = async (
  language: string,
  namespace: string,
  fetcher: typeof fetch
): Promise<ContentTranslationFile | null> => {
  const url = `${CONTENT_TRANSLATION_BASE_URL}/${encodeURIComponent(language)}/${encodeURIComponent(namespace)}.json`;
  try {
    const response = await fetcher(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if (response.status === 404) return {};
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return isContentTranslationFile(payload) ? payload : null;
  } catch {
    return null;
  }
};

/** One namespace's extra names: a 404 is no extra names, any other failure `null`. */
const fetchExtraContentNames = async (
  url: string,
  fetcher: typeof fetch
): Promise<ExtraContentNames | null> => {
  try {
    const response = await fetcher(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if (response.status === 404) return NO_EXTRA_CONTENT_NAMES;
    if (!response.ok) return null;
    return parseExtraContentNames(await response.json());
  } catch {
    return null;
  }
};

export const createContentTranslation = (options: ContentTranslationOptions) => {
  const modeState = $state<{ mode: ContentTransMode | null }>({ mode: null });
  /**
   * Loaded sources by `community/<language>/<namespace>` or `extra/<language>/<namespace>`;
   * `null` when one could not be read.
   */
  const sources = $state<{
    byKey: Record<string, ContentTranslationFile | ExtraContentNames | null>;
  }>({ byKey: {} });
  // Not reactive on purpose: a render that asks for a source must not write state it reads.
  let requested: Record<string, true> = {};
  let sourceFetch = options.fetcher;
  let storedModeScheduled = false;

  /**
   * The saved mode: the shared cookie, else the legacy localStorage key; null when none is saved
   * or storage is unavailable.
   */
  const readStoredContentTransMode = (): ContentTransMode | null => {
    const fromCookie = parseContentTransMode(options.modeCookie.read());
    if (fromCookie !== null) return fromCookie;
    try {
      return parseContentTransMode(localStorage.getItem(CONTENT_TRANS_MODE_STORAGE_KEY));
    } catch {
      // Storage can be unavailable in privacy-restricted browsing contexts.
      return null;
    }
  };

  // The first lookup in the browser happens while the page hydrates, which must render what the
  // server rendered (the default mode); the saved mode applies right after.
  const applyStoredModeAfterHydration = (): void => {
    if (storedModeScheduled || !isBrowser()) return;
    storedModeScheduled = true;
    setTimeout(() => {
      if (modeState.mode !== null) return;
      const stored = readStoredContentTransMode();
      if (stored !== null) modeState.mode = stored;
    }, 0);
  };

  /** Saves the mode chosen on the Settings page and applies it to every open page of the tab. */
  const saveContentTransMode = (mode: ContentTransMode): void => {
    modeState.mode = mode;
    options.modeCookie.write(mode);
    try {
      localStorage.setItem(CONTENT_TRANS_MODE_STORAGE_KEY, mode);
    } catch {
      // Storage can be unavailable; the cookie and this tab still have the choice.
    }
  };

  /** The mode in effect: the visitor's saved choice once hydrated, else the default. */
  const currentContentTransMode = (): ContentTransMode => {
    applyStoredModeAfterHydration();
    return modeState.mode ?? DEFAULT_CONTENT_TRANS_MODE;
  };

  /** Replaces the fetch the sources load with; `null` loads nothing (tests). */
  const setContentTranslationFetcher = (fetcher: typeof fetch | null): void => {
    sourceFetch = fetcher;
  };

  /** Clears the loaded sources and the mode (tests). */
  const resetContentTranslationState = (): void => {
    requested = {};
    sources.byKey = {};
    modeState.mode = null;
    storedModeScheduled = false;
  };

  /**
   * A source, starting its load the first time it is asked for; `undefined` while loading. The
   * load writes state only when it settles, never during the render that asked.
   */
  const loadedSource = <T extends ContentTranslationFile | ExtraContentNames>(
    key: string,
    load: (fetcher: typeof fetch) => Promise<T | null>
  ): T | null | undefined => {
    if (!Object.hasOwn(requested, key) && sourceFetch !== null) {
      requested[key] = true;
      void load(sourceFetch).then((value) => {
        sources.byKey[key] = value;
      });
    }
    return sources.byKey[key] as T | null | undefined;
  };

  const communityFile = (language: string, namespace: string) =>
    loadedSource(`community/${language}/${namespace}`, (fetcher) =>
      fetchContentTranslationFile(language, namespace, fetcher)
    );

  /** The pair's extra names; `null` too when no extra names source is configured. */
  const extraNames = (
    language: string,
    namespace: string
  ): ExtraContentNames | null | undefined => {
    const url = extraContentNamesUrl(language, namespace, options.extraNamesBaseUrl());
    return url === null
      ? null
      : loadedSource(`extra/${language}/${namespace}`, (fetcher) =>
          fetchExtraContentNames(url, fetcher)
        );
  };

  /**
   * The translation of `namespace:key` from the sources in order (see the top of this module).
   * `undefined` while a source of the namespace is loading (or none could be read), `null` when
   * the sources have no entry.
   */
  const lookupLoadedTranslation = (
    contentKey: string,
    uiLocale: string
  ): string | null | undefined => {
    const parts = splitContentKey(contentKey);
    if (parts === null) return undefined;
    const { namespace, key } = parts;
    const language = contentTranslationLanguage(uiLocale);
    const fallback = CONTENT_TRANSLATION_FALLBACK_LANGUAGE;
    // A bare character id names the whole name, composed as the language orders it.
    const read = (file: ContentTranslationFile | null | undefined, inLanguage: string) =>
      !file
        ? null
        : namespace === "character_name" && !key.includes(".")
          ? composeCharacterName(file, key, inLanguage)
          : readTranslationKey(file, key);

    const japaneseFile = communityFile(fallback, namespace);
    if (language === fallback) {
      if (japaneseFile === undefined) return undefined;
      return japaneseFile === null ? undefined : read(japaneseFile, fallback);
    }
    const names = extraNames(language, namespace);
    const file = communityFile(language, namespace);
    if (names === undefined || file === undefined || japaneseFile === undefined) return undefined;
    if (!names && !file && !japaneseFile) return undefined;

    const japanese = read(japaneseFile, fallback);
    // An extra name counts only when it differs from the Japanese entry.
    const extra = (map: Record<string, string> | null | undefined): string | null => {
      const text = read(map, language);
      return text && (!japanese || distinctTranslation(japanese, text) !== null) ? text : null;
    };
    return extra(names?.first) || read(file, language) || extra(names?.last) || japanese || null;
  };

  /**
   * The translation of `namespace:key`; browser only, and never in mode "original". Before the
   * saved mode applies, a saved "original" already keeps the sources from loading: the lookup
   * answers `undefined` either way while they load, so the hydrating render is unchanged.
   */
  const lookupPageContentTranslation = (contentKey: string): string | null | undefined => {
    if (!isBrowser() || currentContentTransMode() === "original") return undefined;
    if (modeState.mode === null && readStoredContentTransMode() === "original") return undefined;
    return lookupLoadedTranslation(contentKey, options.uiLocale() || "en");
  };

  /** A plain string in the current mode (`original | translated` in mode "both"). */
  const pageContentTransText = (contentKey: string, original: string): string =>
    contentTransText(currentContentTransMode(), original, lookupPageContentTranslation(contentKey));

  /** The name as the region writes it, the translated name, or `original | translated`, by mode. */
  const characterNameText = (characterId: number | null | undefined, original: string): string =>
    characterId === null || characterId === undefined
      ? original
      : pageContentTransText(`character_name:${characterId}`, original);

  return {
    readStoredContentTransMode,
    saveContentTransMode,
    currentContentTransMode,
    setContentTranslationFetcher,
    resetContentTranslationState,
    lookupPageContentTranslation,
    pageContentTransText,
    characterNameText
  };
};
