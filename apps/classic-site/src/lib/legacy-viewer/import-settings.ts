// The original viewer kept its settings in one localStorage object. On its old host the first
// visit copies them to where this site and Reborn keep theirs, in an inline script that runs
// before every other one, so the first paint already follows them. A setting already saved here
// or in the cookies the Reborn sites share is left alone, and so is one still at its default,
// which the original viewer saved for everyone.
import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import {
  CONTENT_TRANS_MODE_COOKIE_NAME,
  CONTENT_TRANS_MODE_STORAGE_KEY,
  CONTENT_TRANS_MODES,
  DEFAULT_CONTENT_TRANS_MODE
} from "@platform/ui-classic/content-translation";
import {
  normalizeSharedCookieDomain,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_SETTING_COOKIE_MAX_AGE_SECONDS,
  SHARED_THEME_MODE_COOKIE_NAME,
  SHARED_UI_LOCALE_COOKIE_NAME
} from "@platform/ui-shell/shared-settings";
import { supportedRegions } from "#content/lib/domain/regions.js";
import {
  DEFAULT_REGION,
  LEGACY_PREFERRED_REGION_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME,
  PREFERRED_REGION_STORAGE_KEY
} from "#content/lib/i18n/region.js";
import { matchClassicLocale } from "#classic/i18n/locales.js";
import { offeredClassicLocales } from "#classic/i18n/messages.js";
import {
  CONTENT_DISPLAY_STORAGE_KEY,
  LEGACY_THEME_STORAGE_KEYS
} from "#classic/settings/classic-settings.svelte.js";
import { LEGACY_SETTINGS_STORAGE_KEY } from "./saved-settings";

export const LEGACY_SETTINGS_PLACEHOLDER = "<!-- %classic.legacy-settings-script% -->";

/** The languages the original viewer offered, as it saved them. */
const LEGACY_LANGUAGES =
  "en zh-CN zh-TW ja ko fr es it pl pt-BR id th ru de ms ca_ES pt ar cs bg vi_VN".split(" ");

type ImportedSetting = {
  /** The field of the original viewer's settings. */
  readonly field: string;
  /** The value to save for each value it can have; any other value is not copied. */
  readonly values: Readonly<Record<string, string>>;
  readonly cookie: string;
  /** Cookies and localStorage keys that already hold a choice made on these sites. */
  readonly savedCookies: readonly string[];
  readonly savedKeys: readonly string[];
};

const sameValues = (values: readonly string[]): Record<string, string> =>
  Object.fromEntries(values.map((value) => [value, value]));

export const createLegacySettingsConfig = () => ({
  storageKey: LEGACY_SETTINGS_STORAGE_KEY,
  cookieDomain: normalizeSharedCookieDomain(PUBLIC_SHARED_COOKIE_DOMAIN),
  cookieMaxAge: SHARED_SETTING_COOKIE_MAX_AGE_SECONDS,
  contentDisplayKey: CONTENT_DISPLAY_STORAGE_KEY,
  settings: [
    {
      field: "displayMode",
      values: sameValues(["light", "dark"]),
      cookie: SHARED_THEME_MODE_COOKIE_NAME,
      savedCookies: [SHARED_THEME_MODE_COOKIE_NAME],
      savedKeys: [LEGACY_THEME_STORAGE_KEYS.mode]
    },
    {
      field: "region",
      values: sameValues(supportedRegions.filter((region) => region !== DEFAULT_REGION)),
      cookie: SHARED_PREFERRED_REGION_COOKIE_NAME,
      savedCookies: [SHARED_PREFERRED_REGION_COOKIE_NAME, LEGACY_PREFERRED_REGION_COOKIE_NAME],
      savedKeys: [PREFERRED_REGION_STORAGE_KEY]
    },
    {
      field: "lang",
      values: Object.fromEntries(
        // The offered locales too: `updateLegacySetting` writes them.
        [...LEGACY_LANGUAGES, ...offeredClassicLocales].flatMap((language) => {
          const locale = matchClassicLocale(language, offeredClassicLocales);
          return locale === null ? [] : [[language, locale]];
        })
      ),
      cookie: SHARED_UI_LOCALE_COOKIE_NAME,
      savedCookies: [SHARED_UI_LOCALE_COOKIE_NAME, LEGACY_UI_LOCALE_COOKIE_NAME],
      savedKeys: []
    },
    {
      field: "contentTransMode",
      values: sameValues(CONTENT_TRANS_MODES.filter((mode) => mode !== DEFAULT_CONTENT_TRANS_MODE)),
      cookie: CONTENT_TRANS_MODE_COOKIE_NAME,
      savedCookies: [CONTENT_TRANS_MODE_COOKIE_NAME],
      savedKeys: [CONTENT_TRANS_MODE_STORAGE_KEY]
    }
  ] satisfies ImportedSetting[]
});

// Plain JavaScript every supported browser parses. Cookies are written as
// `buildSharedSettingCookie` (@platform/ui-shell/shared-settings) writes them.
const importScriptSource = String.raw`(config) => {
  try {
    const old = JSON.parse(localStorage.getItem(config.storageKey) || "null");
    if (!old || typeof old !== "object") return;
    const cookieNames = document.cookie.split(";").map((part) => part.split("=")[0].trim());
    const host = location.hostname.toLowerCase();
    const domain = config.cookieDomain;
    const shared = domain && (host === domain || host.endsWith("." + domain));
    const attributes =
      "; Path=/; Max-Age=" + config.cookieMaxAge + "; SameSite=Lax" +
      (shared ? "; Domain=" + domain : "") +
      (location.protocol === "https:" ? "; Secure" : "");
    for (const setting of config.settings) {
      const value = old[setting.field];
      if (typeof value !== "string" || !Object.hasOwn(setting.values, value)) continue;
      if (setting.savedCookies.some((name) => cookieNames.includes(name))) continue;
      if (setting.savedKeys.some((key) => localStorage.getItem(key) !== null)) continue;
      document.cookie =
        setting.cookie + "=" + encodeURIComponent(setting.values[value]) + attributes;
    }
    if (
      (old.isShowSpoiler === true || old.isSpoilerMosaicked === false) &&
      localStorage.getItem(config.contentDisplayKey) === null
    ) {
      localStorage.setItem(
        config.contentDisplayKey,
        JSON.stringify({
          showSpoilerContent: old.isShowSpoiler === true,
          mosaickedSpoilerContent: old.isSpoilerMosaicked !== false
        })
      );
    }
  } catch {
    // Storage or cookies are unavailable, or the old value is unreadable: the defaults apply.
  }
}`;

/** The same for every visitor, so the edge can cache the page. */
export const createLegacySettingsScript = (): string => {
  const config = JSON.stringify(createLegacySettingsConfig()).replaceAll("<", String.raw`\u003c`);
  return `<script>\n(${importScriptSource})(${config});\n</script>`;
};
