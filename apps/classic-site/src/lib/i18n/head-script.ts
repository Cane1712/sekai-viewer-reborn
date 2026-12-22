// The inline scripts that run before first paint: one picks the visitor's language, one moves a
// visitor whose saved region or spoiler setting differs from the URL to the URL of their settings.
// `#content/lib/i18n/head-script.js` knows only Reborn's five languages, so this one carries the
// classic list.
import { PUBLIC_REBORN_SITE_BASE_URL } from "$app/env/public";
import {
  I18N_PENDING_ATTRIBUTE,
  I18N_PENDING_TIMEOUT_MS,
  repoLocaleByUiLocale,
  UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER
} from "@platform/i18n-runtime";
import { matchesPageRoute } from "@platform/ui-classic/paths";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { supportedRegions } from "#content/lib/domain/regions.js";
import { UI_LOCALE_COOKIE_NAMES } from "#content/lib/i18n/client-locale.js";
import {
  DEFAULT_REGION,
  LEGACY_PREFERRED_REGION_COOKIE_NAME,
  PREFERRED_REGION_STORAGE_KEY
} from "#content/lib/i18n/region.js";
import { getRouteI18nNamespaces } from "#content/lib/i18n/route-namespaces.js";
import { getI18nBaseUrl, toRemoteNamespace } from "#content/lib/i18n/runtime.js";
import * as mediaLab from "#media-lab/lib/i18n/runtime.js";
import * as tools from "#tools/lib/i18n/runtime.js";
import { REGION_QUERY_ROUTE_IDS } from "#content/lib/region-query.js";
import { SPOILER_QUERY_ROUTE_IDS } from "#content/lib/spoiler-query.js";
import { CONTENT_DISPLAY_STORAGE_KEY } from "#classic/settings/classic-settings.svelte.js";
import {
  createLegacySettingsScript,
  LEGACY_SETTINGS_PLACEHOLDER
} from "../legacy-viewer/import-settings";
import { rebornAppOf } from "../reborn-apps";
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

// Plain JavaScript every supported browser parses. `match` is `matchClassicLocale` of
// ./locales.ts; i18n.test.ts holds the two to the same answers.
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

export type ClassicPageQueryScriptConfig = {
  /** Whether the page renders the region in its `region` parameter (`isRegionQueryRoute`). */
  readonly regionQuery: boolean;
  /** Whether the page renders spoilers by its `spoiler` parameter (`isSpoilerQueryRoute`). */
  readonly spoilerQuery: boolean;
  readonly regions: readonly string[];
  readonly defaultRegion: string;
  readonly regionCookies: readonly string[];
  readonly regionStorageKeys: readonly string[];
  readonly contentDisplayStorageKey: string;
  /** Reborn's base URL; a visit from that origin brings Reborn's spoiler setting in its URL. */
  readonly rebornBaseUrl: string;
};

// Plain JavaScript, run before first paint. It sends a visitor whose saved region or spoiler
// setting differs from the URL to the URL of their settings, as `getPageQueryTarget`
// (#content/lib/region-query.ts) computes it; head-script.test.ts holds the two to the same
// answers. The saved values are read as `resolvePreferredRegion` (#content/lib/i18n/region.ts) and
// `readContentDisplaySettings` (../settings/classic-settings.svelte.ts) read them.
const pageQueryScriptSource = String.raw`(config) => {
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
  const readStorage = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      // Storage can be unavailable in privacy-restricted browsing contexts.
      return null;
    }
  };
  const valid = (value) => (config.regions.includes(value) ? value : null);
  const url = new URL(location.href);
  let changed = false;

  if (config.regionQuery) {
    const current = url.searchParams.getAll("region");
    if (current.length !== 1 || valid(current[0]) === null) {
      let saved = null;
      for (const name of config.regionCookies) saved = saved ?? valid(readCookie(name));
      if (saved === null) {
        const stored = readStorage(config.regionStorageKeys[0]);
        saved = valid(stored === null ? readStorage(config.regionStorageKeys[1]) : stored);
      }
      saved = saved ?? config.defaultRegion;
      if (saved !== config.defaultRegion || current.length > 0) {
        const spoiler = url.searchParams.getAll("spoiler");
        url.searchParams.delete("region");
        url.searchParams.delete("spoiler");
        if (saved !== config.defaultRegion) url.searchParams.set("region", saved);
        for (const value of spoiler) url.searchParams.append("spoiler", value);
        changed = true;
      }
    }
  }

  if (config.spoilerQuery) {
    const values = url.searchParams.getAll("spoiler");
    const inUrl = values.length === 1 && values[0] === "true";
    let settings = {};
    try {
      const parsed = JSON.parse(readStorage(config.contentDisplayStorageKey) || "{}");
      if (parsed && typeof parsed === "object") settings = parsed;
    } catch {
      // An unreadable value reads as the defaults.
    }
    let spoiler = settings.showSpoilerContent === true;
    // Reborn on another origin keeps its own storage: arriving from it, this page adopts the
    // setting its URL carries.
    try {
      const from = new URL(document.referrer).origin;
      if (
        config.rebornBaseUrl &&
        from === new URL(config.rebornBaseUrl, location.href).origin &&
        from !== location.origin &&
        spoiler !== inUrl
      ) {
        spoiler = inUrl;
        settings.showSpoilerContent = spoiler;
        localStorage.setItem(config.contentDisplayStorageKey, JSON.stringify(settings));
      }
    } catch {
      // No referrer, or storage is unavailable: the saved setting applies.
    }
    if (spoiler ? !inUrl : values.length > 0) {
      if (spoiler) url.searchParams.set("spoiler", "true");
      else url.searchParams.delete("spoiler");
      changed = true;
    }
  }

  if (!changed) return;
  // The page for the URL stays hidden while the page for the settings loads. If that navigation
  // does not happen (blocked, slow, or this page is restored from the back/forward cache), it
  // shows again.
  const root = document.documentElement;
  const show = () => {
    root.style.visibility = "";
  };
  root.style.visibility = "hidden";
  setTimeout(show, 5000);
  addEventListener("pageshow", (event) => {
    if (event.persisted) show();
  });
  try {
    location.replace(url.href);
  } catch {
    // A sandboxed document cannot navigate itself.
    show();
  }
}`;

const toScriptJson = (value: unknown): string =>
  JSON.stringify(value).replaceAll("<", String.raw`\u003c`);

/**
 * The Reborn dictionary files of a path, as `loadClassicMessageBundle` (./runtime.ts) fetches
 * them: content's, and for a tools or media lab page that app's too.
 */
const rebornDictionaryFiles = (pathname: string): string[] => {
  const files = getRouteI18nNamespaces(pathname).map(toRemoteNamespace);
  const app = rebornAppOf(pathname);
  if (app === "tools") files.push(...tools.layoutI18nNamespaces.map(tools.toRemoteNamespace));
  if (app === "mediaLab") {
    files.push(...mediaLab.mediaLabI18nNamespaces.map(mediaLab.toRemoteNamespace));
  }
  return [...new Set(files)];
};

/** The script's configuration for a path (base path removed); the same for every visitor. */
export const createClassicHeadScriptConfig = (pathname: string): ClassicHeadScriptConfig => ({
  cookies: UI_LOCALE_COOKIE_NAMES,
  offered: offeredClassicLocales,
  rebornRepoLocales: Object.fromEntries(
    offeredClassicLocales.map((locale) => [locale, repoLocaleByUiLocale[toRebornLocale(locale)]])
  ),
  baseUrl: getI18nBaseUrl(),
  files: rebornDictionaryFiles(pathname),
  pendingAttribute: I18N_PENDING_ATTRIBUTE,
  timeoutMs: I18N_PENDING_TIMEOUT_MS
});

export const createClassicHeadScript = (pathname: string): string =>
  `<script>\n(${headScriptSource})(${toScriptJson(createClassicHeadScriptConfig(pathname))});\n</script>`;

/** The page query script's configuration for a path (base path removed). */
export const createClassicPageQueryScriptConfig = (
  pathname: string
): ClassicPageQueryScriptConfig => ({
  regionQuery: matchesPageRoute(pathname, [...REGION_QUERY_ROUTE_IDS]),
  spoilerQuery: matchesPageRoute(pathname, [...SPOILER_QUERY_ROUTE_IDS]),
  regions: supportedRegions,
  defaultRegion: DEFAULT_REGION,
  regionCookies: [SHARED_PREFERRED_REGION_COOKIE_NAME, LEGACY_PREFERRED_REGION_COOKIE_NAME],
  // The second key is the home page's region of earlier releases, read by `resolvePreferredRegion`.
  regionStorageKeys: [PREFERRED_REGION_STORAGE_KEY, "home-region"],
  contentDisplayStorageKey: CONTENT_DISPLAY_STORAGE_KEY,
  rebornBaseUrl: PUBLIC_REBORN_SITE_BASE_URL?.trim() ?? ""
});

/** The page query script for a path, or nothing on a page whose URL carries no setting. */
export const createClassicPageQueryScript = (pathname: string): string => {
  const config = createClassicPageQueryScriptConfig(pathname);
  if (!config.regionQuery && !config.spoilerQuery) return "";
  return `<script>\n(${pageQueryScriptSource})(${toScriptJson(config)});\n</script>\n`;
};

/** A `transformPageChunk` that writes the scripts for `pathname` in place of the placeholders. */
export const createClassicHeadScriptTransform = (
  pathname: string
): ((input: { html: string }) => string) => {
  let filled = false;
  return ({ html }) => {
    if (filled || !html.includes(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER)) return html;
    filled = true;
    return html
      .replace(LEGACY_SETTINGS_PLACEHOLDER, createLegacySettingsScript)
      .replace(
        UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER,
        () => createClassicPageQueryScript(pathname) + createClassicHeadScript(pathname)
      );
  };
};
