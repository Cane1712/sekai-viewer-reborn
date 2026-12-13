import { I18N_PENDING_ATTRIBUTE, I18N_PENDING_TIMEOUT_MS } from "./head-script.js";
import type { I18nMessages } from "./index.js";
import { resolveBrowserUiLocale, type SupportedUiLocale } from "./ui-locale.js";

/**
 * Resolves a dictionary bundle within `timeoutMs`, falling back to `fallbackMessages` (the
 * bundled English) on a failure or timeout.
 */
export const resolveI18nMessageBundle = async (
  loadBundle: () => Promise<I18nMessages>,
  fallbackMessages: I18nMessages,
  timeoutMs = I18N_PENDING_TIMEOUT_MS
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

const readDocumentCookie = (name: string): string | null => {
  try {
    const prefix = `${name}=`;
    const cookie = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    return cookie === undefined ? null : decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    // Cookies are unavailable in sandboxed documents; a value may not decode.
    return null;
  }
};

const readBrowserLanguages = (): readonly string[] | undefined => {
  try {
    return navigator.languages;
  } catch {
    return undefined;
  }
};

/**
 * The visitor's UI locale in the browser: the first of `cookieNames` holding a recognized
 * locale (the shared cookie, then the site's legacy one), then `navigator.languages`, then the
 * site default. The inline head script (`createUiLocaleHeadScript`) does the same before first
 * paint.
 */
export const resolveVisitorUiLocale = (
  cookieNames: readonly string[],
  fallback: SupportedUiLocale
): SupportedUiLocale =>
  resolveBrowserUiLocale(cookieNames.map(readDocumentCookie), readBrowserLanguages(), fallback);

// Browser only: the server always renders the bundled English and never reads this.
let activatedUiLocale: SupportedUiLocale | null = null;

/** The visitor's locale once the root layout has activated it, or null before (hydration). */
export const getActivatedUiLocale = (): SupportedUiLocale | null => activatedUiLocale;

export const activateUiLocale = (locale: SupportedUiLocale): void => {
  activatedUiLocale = locale;
};

/** Shows the UI text the inline head script hid while the dictionary loaded. */
export const revealPendingUiText = (): void => {
  document.documentElement.removeAttribute(I18N_PENDING_ATTRIBUTE);
};

/** What a site's root load returns for the UI text. */
export type UiText = { readonly uiLocale: SupportedUiLocale; readonly i18nMessages: I18nMessages };

/**
 * The UI text of a site's universal root load. The server and the hydrating first render get
 * the bundled English (`englishMessages`), so the HTML is the same for every visitor. Once the
 * root layout has activated the visitor's locale, `loadBundle` fetches its dictionary, with
 * the bundled English after `timeoutMs` or on a failure. English is never fetched.
 */
export const loadUiText = async (
  browser: boolean,
  loadBundle: (locale: SupportedUiLocale) => Promise<I18nMessages>,
  englishMessages: I18nMessages,
  timeoutMs?: number
): Promise<UiText> => {
  const readLocale = (): SupportedUiLocale => (browser ? activatedUiLocale : null) ?? "en";
  for (;;) {
    const uiLocale = readLocale();
    const i18nMessages =
      uiLocale === "en"
        ? englishMessages
        : await resolveI18nMessageBundle(() => loadBundle(uiLocale), englishMessages, timeoutMs);
    // The visitor may have picked another language while the dictionary loaded; a result
    // for the old one must not replace the text of the language now chosen.
    if (readLocale() === uiLocale) return { uiLocale, i18nMessages };
  }
};
