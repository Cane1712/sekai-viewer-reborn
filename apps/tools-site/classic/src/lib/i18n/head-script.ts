// The inline script that picks the visitor's language before first paint. Reborn's own head
// script knows only Reborn's languages, so this one carries the skin's list.
import {
  I18N_PENDING_ATTRIBUTE,
  I18N_PENDING_TIMEOUT_MS,
  repoLocaleByUiLocale,
  UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER
} from "@platform/i18n-runtime";
import { UI_LOCALE_COOKIE_NAMES } from "#lib/i18n/client-locale.js";
import { getI18nBaseUrl, toRemoteNamespace } from "#lib/i18n/runtime.js";
import { getRebornRouteNamespaces } from "./runtime";
import { toRebornLocale, type ClassicLocale } from "./locales";
import { offeredClassicLocales } from "./messages";

export type ClassicHeadScriptConfig = {
  readonly cookies: readonly string[];
  readonly offered: readonly ClassicLocale[];
  /** The Reborn dictionary folder of each offered locale; English needs no file. */
  readonly rebornRepoLocales: Readonly<Record<string, string>>;
  readonly baseUrl: string;
  readonly files: readonly string[];
  readonly pendingAttribute: string;
  readonly timeoutMs: number;
};

// Plain JavaScript every supported browser parses. `match` mirrors `matchClassicLocale`;
// i18n.test.ts holds the two to the same answers.
const headScriptSource = String.raw`(config) => {
  const root = document.documentElement;
  const lower = (value) => value.toLowerCase();
  const matchChinese = (subtags) => {
    let index = /^[a-z]{3}$/.test(subtags[1] || "") ? 2 : 1;
    const script = /^[a-z]{4}$/.test(subtags[index] || "") ? subtags[index++] : "";
    const region = /^(?:[a-z]{2}|[0-9]{3})$/.test(subtags[index] || "") ? subtags[index] : "";
    const cantonese = subtags[0] === "yue" || subtags[1] === "yue";
    if (script === "hant" || (cantonese && script !== "hans")) return "zh-TW";
    return !script && ["tw", "hk", "mo"].includes(region) ? "zh-TW" : "zh-CN";
  };
  const match = (value) => {
    if (typeof value !== "string") return null;
    const tag = lower(value.trim().split("_").join("-"));
    if (!tag) return null;
    const exact = config.offered.find((locale) => lower(locale) === tag);
    if (exact) return exact;
    const subtags = tag.split("-");
    const primary = subtags[0];
    if (primary === "zh" || primary === "cmn" || primary === "yue") {
      const cantonese = primary === "yue" || subtags[1] === "yue";
      if (cantonese && !subtags.includes("hans") && config.offered.includes("yue")) return "yue";
      const chinese = matchChinese(subtags);
      return config.offered.includes(chinese) ? chinese : null;
    }
    if (!/^[a-z]{2,3}$/.test(primary)) return null;
    const same = config.offered.filter((locale) => lower(locale).split("-")[0] === primary);
    return same.find((locale) => lower(locale) === primary) || same[0] || null;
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
  let locale = "en";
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
  const repoLocale = config.rebornRepoLocales[locale];
  if (!repoLocale || repoLocale === "en") return;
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
    for (const file of config.files) {
      addLink("preload", config.baseUrl + "/" + repoLocale + "/" + file + ".json");
    }
  } catch {
    // Preloading only speeds the later fetch up; the app loads the files either way.
  }
}`;

const toScriptJson = (value: unknown): string =>
  JSON.stringify(value).replaceAll("<", String.raw`<`);

/** The same for every visitor and every page, as every tools page loads the same namespaces. */
export const createClassicHeadScriptConfig = (): ClassicHeadScriptConfig => ({
  cookies: UI_LOCALE_COOKIE_NAMES,
  offered: offeredClassicLocales,
  rebornRepoLocales: Object.fromEntries(
    offeredClassicLocales.map((locale) => [locale, repoLocaleByUiLocale[toRebornLocale(locale)]])
  ),
  baseUrl: getI18nBaseUrl(),
  files: getRebornRouteNamespaces().map(toRemoteNamespace),
  pendingAttribute: I18N_PENDING_ATTRIBUTE,
  timeoutMs: I18N_PENDING_TIMEOUT_MS
});

export const createClassicHeadScript = (): string =>
  `<script>\n(${headScriptSource})(${toScriptJson(createClassicHeadScriptConfig())});\n</script>`;

/** A `transformPageChunk` that writes the script in place of the placeholder. */
export const createClassicHeadScriptTransform = (): ((input: { html: string }) => string) => {
  let filled = false;
  return ({ html }) => {
    if (filled || !html.includes(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER)) return html;
    filled = true;
    return html.replace(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER, () => createClassicHeadScript());
  };
};
