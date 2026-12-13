import {
  repoLocaleByUiLocale,
  uiLocaleByPrimaryLanguage,
  type SupportedUiLocale
} from "./ui-locale.js";

/** Set on `<html>` while UI text waits for the visitor's dictionary (see each app's CSS). */
export const I18N_PENDING_ATTRIBUTE = "data-i18n-pending";

/** The longest UI text stays hidden; the page then shows the bundled English. */
export const I18N_PENDING_TIMEOUT_MS = 2_500;

/** Marks where `app.html` takes the inline language script. */
export const UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER = "<!-- %sekai.i18n.head-script% -->";

export const trimTrailingSlash = (value: string): string => {
  const trimmed = value.trim();
  let end = trimmed.length;
  while (end > 0 && trimmed[end - 1] === "/") end -= 1;
  return trimmed.slice(0, end);
};

export type UiLocaleHeadScriptOptions = {
  /** Saved-locale cookies in precedence order: the shared cookie, then the site's legacy one. */
  readonly cookieNames: readonly string[];
  /** The site default, used when nothing saved and no browser language matches. */
  readonly fallback: SupportedUiLocale;
  /** The dictionary host and path; the runtime fetches `<baseUrl>/<repoLocale>/<file>.json`. */
  readonly baseUrl: string;
  /** The route's dictionary files without locale and extension, such as `tools-site/common`. */
  readonly files: readonly string[];
};

// Runs in the page before first paint, as plain JavaScript that every supported browser
// parses. It picks the locale like `resolveVisitorUiLocale` (`matchUiLocale` for each saved
// value, then each browser language) and sets `lang`. For a language other than English it
// hides the UI text (`I18N_PENDING_ATTRIBUTE`) for at most `timeoutMs`, and preloads the
// route's dictionary files in that language so the app's fetch reuses the responses.
// `head-script.test.ts` holds it to the module functions.
const headScriptSource = String.raw`(config) => {
  const root = document.documentElement;
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const match = (value) => {
    const subtags =
      typeof value === "string" ? value.trim().replace(/_/g, "-").toLowerCase().split("-") : [];
    const primary = subtags[0] || "";
    const language = primary === "cmn" || primary === "yue" ? "zh" : primary;
    if (language !== "zh") {
      return /^[a-z]{2,3}$/.test(language) && has(config.languages, language)
        ? config.languages[language]
        : null;
    }
    let index = /^[a-z]{3}$/.test(subtags[1] || "") ? 2 : 1;
    const script = /^[a-z]{4}$/.test(subtags[index] || "") ? subtags[index++] : "";
    const region = /^(?:[a-z]{2}|\d{3})$/.test(subtags[index] || "") ? subtags[index] : "";
    const cantonese = primary === "yue" || subtags[1] === "yue";
    if (script === "hant" || (cantonese && script !== "hans")) return "zh-TW";
    return !script && ["tw", "hk", "mo"].includes(region) ? "zh-TW" : "zh-CN";
  };
  const readCookie = (name) => {
    try {
      const prefix = name + "=";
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
  let languages = [];
  try {
    languages = Array.from(navigator.languages || []);
  } catch {
    languages = [];
  }
  let locale = config.fallback;
  for (const value of config.cookies.map(readCookie).concat(languages)) {
    const matched = match(value);
    if (matched) {
      locale = matched;
      break;
    }
  }

  root.lang = locale;
  if (locale === "en") return;
  root.setAttribute(config.pendingAttribute, "");
  setTimeout(() => root.removeAttribute(config.pendingAttribute), config.timeoutMs);
  try {
    const addLink = (rel, href) => {
      const link = document.createElement("link");
      link.rel = rel;
      link.href = href;
      link.crossOrigin = "anonymous";
      if (rel === "preload") link.setAttribute("as", "fetch");
      document.head.appendChild(link);
    };
    addLink("preconnect", new URL(config.baseUrl, document.baseURI).origin);
    // English is bundled with the app, so only the visitor's language is fetched.
    const repoLocale = has(config.repoLocales, locale) ? config.repoLocales[locale] : locale;
    for (const file of config.files) {
      addLink("preload", config.baseUrl + "/" + repoLocale + "/" + file + ".json");
    }
  } catch {
    // Preloading only speeds the later fetch up; the app loads the files either way.
  }
}`;

// The value lands inside an inline script element.
const toScriptJson = (value: unknown): string =>
  JSON.stringify(value).replaceAll("<", String.raw`\u003c`);

/**
 * The inline `<script>` that picks the visitor's UI language before first paint. Its
 * configuration depends on the site, the deployment, and the route only, never on the
 * visitor, so every visitor gets the same HTML.
 */
export const createUiLocaleHeadScript = ({
  cookieNames,
  fallback,
  baseUrl,
  files
}: UiLocaleHeadScriptOptions): string => {
  const config = {
    cookies: cookieNames,
    fallback,
    languages: uiLocaleByPrimaryLanguage,
    repoLocales: repoLocaleByUiLocale,
    baseUrl: trimTrailingSlash(baseUrl),
    files,
    pendingAttribute: I18N_PENDING_ATTRIBUTE,
    timeoutMs: I18N_PENDING_TIMEOUT_MS
  };
  return `<script>\n(${headScriptSource})(${toScriptJson(config)});\n</script>`;
};

/**
 * A `transformPageChunk` that puts the script from `createScript` in place of
 * `UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER` once; later (streamed) chunks pass through unchanged.
 */
export const createUiLocaleHeadScriptTransform = (
  createScript: () => string
): ((input: { html: string }) => string) => {
  let filled = false;
  return ({ html }) => {
    if (filled || !html.includes(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER)) return html;
    filled = true;
    return html.replace(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER, createScript);
  };
};
