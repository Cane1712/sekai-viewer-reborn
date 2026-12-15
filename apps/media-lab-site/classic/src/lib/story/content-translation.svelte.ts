// The community files and saved mode apply after hydration, so the page the edge caches is the
// same for everyone. Unlike the kit's `createContentTranslation`, a name shows as soon as a file
// that has it loads, and the mode is not shared with the other sites.
import { getActivatedClassicLocale } from "#classic/i18n/runtime.js";
import {
  CONTENT_TRANS_MODE_STORAGE_KEY,
  CONTENT_TRANSLATION_BASE_URL,
  CONTENT_TRANSLATION_FALLBACK_LANGUAGE,
  CONTENT_TRANS_MODES,
  DEFAULT_CONTENT_TRANS_MODE,
  composeCharacterName,
  contentTransText,
  contentTranslationLanguage,
  isContentTranslationFile,
  readTranslationKey,
  type ContentTransMode,
  type ContentTranslationFile
} from "#classic/story/content-translation.js";

const modeState = $state<{ mode: ContentTransMode | null }>({ mode: null });
/** Community files by `<language>/<namespace>`; `null` when one could not be read. */
const files = $state<{ byKey: Record<string, ContentTranslationFile | null> }>({ byKey: {} });

const isBrowser = (): boolean => typeof window !== "undefined";

export const readStoredContentTransMode = (): ContentTransMode | null => {
  try {
    const stored = localStorage.getItem(CONTENT_TRANS_MODE_STORAGE_KEY);
    return (CONTENT_TRANS_MODES as readonly string[]).includes(stored ?? "")
      ? (stored as ContentTransMode)
      : null;
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
    return null;
  }
};

let storedModeScheduled = false;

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
export const saveContentTransMode = (mode: ContentTransMode): void => {
  modeState.mode = mode;
  try {
    localStorage.setItem(CONTENT_TRANS_MODE_STORAGE_KEY, mode);
  } catch {
    // Storage can be unavailable; the choice still applies to this tab.
  }
};

/** The mode in effect: the visitor's saved choice once hydrated, else the default. */
export const currentContentTransMode = (): ContentTransMode => {
  applyStoredModeAfterHydration();
  return modeState.mode ?? DEFAULT_CONTENT_TRANS_MODE;
};

const FETCH_TIMEOUT_MS = 8_000;
// Not reactive on purpose: a render that asks for a file must not write state it reads.
let requested: Record<string, true> = {};
// Unit tests of other pages render `ContentTrans` in jsdom; they must not reach the network, so
// tests load nothing unless they set a fetcher.
let communityFetch: typeof fetch | null =
  import.meta.env.MODE === "test" ? null : (input, init) => fetch(input, init);

/** Replaces the fetch the community files load with; `null` loads nothing (tests). */
export const setContentTranslationFetcher = (fetcher: typeof fetch | null): void => {
  communityFetch = fetcher;
};

/** One namespace file: a 404 is an empty namespace, any other failure `null`. */
export const fetchContentTranslationFile = async (
  language: string,
  namespace: string,
  fetcher: typeof fetch = fetch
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

/**
 * The loaded file of `language/namespace`, starting its load the first time it is asked for.
 * `undefined` while loading. The load writes state only when it settles, never during the
 * render that asked.
 */
const communityFile = (
  language: string,
  namespace: string
): ContentTranslationFile | null | undefined => {
  const key = `${language}/${namespace}`;
  if (!Object.hasOwn(requested, key) && communityFetch !== null) {
    requested[key] = true;
    void fetchContentTranslationFile(language, namespace, communityFetch).then((file) => {
      files.byKey[key] = file;
    });
  }
  return files.byKey[key];
};

/** For tests. */
export const resetContentTranslationState = (): void => {
  requested = {};
  files.byKey = {};
  modeState.mode = null;
  storedModeScheduled = false;
};

/** English until the classic text layer is active. */
const pageUiLocale = (): string => getActivatedClassicLocale() ?? "en";

/**
 * The translation of `namespace:key` in the community files of `uiLocale`, then the Japanese
 * ones. `undefined` while no file of the namespace has loaded, `null` when the loaded files have
 * no entry.
 */
const lookupCommunityTranslation = (
  contentKey: string,
  uiLocale: string
): string | null | undefined => {
  const separator = contentKey.indexOf(":");
  if (separator <= 0) return undefined;
  const namespace = contentKey.slice(0, separator);
  const key = contentKey.slice(separator + 1);
  const language = contentTranslationLanguage(uiLocale);
  const languages =
    language === CONTENT_TRANSLATION_FALLBACK_LANGUAGE
      ? [language]
      : [language, CONTENT_TRANSLATION_FALLBACK_LANGUAGE];
  let loaded = false;
  for (const candidate of languages) {
    const file = communityFile(candidate, namespace);
    if (!file) continue;
    loaded = true;
    // A bare character id names the whole name, composed as the language orders it.
    const value =
      namespace === "character_name" && !key.includes(".")
        ? composeCharacterName(file, key, candidate)
        : readTranslationKey(file, key);
    if (value) return value;
  }
  return loaded ? null : undefined;
};

/**
 * The translation for `namespace:key` from the community files (browser only, and never in mode
 * "original").
 */
export const lookupPageContentTranslation = (contentKey: string): string | null | undefined =>
  !isBrowser() || currentContentTransMode() === "original"
    ? undefined
    : lookupCommunityTranslation(contentKey, pageUiLocale());

export const pageContentTransText = (contentKey: string, original: string): string =>
  contentTransText(currentContentTransMode(), original, lookupPageContentTranslation(contentKey));

/** The name as the region writes it, the translated name, or `original | translated`, by mode. */
export const characterNameText = (characterId: number | null | undefined, original: string) =>
  characterId === null || characterId === undefined
    ? original
    : pageContentTransText(`character_name:${characterId}`, original);
