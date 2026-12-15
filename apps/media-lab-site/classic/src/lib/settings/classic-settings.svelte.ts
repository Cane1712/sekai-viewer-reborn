// The visitor's settings, saved in Reborn's shared cookies so choices carry across skins and
// sites. Nothing here runs on the server: every page is the same for every visitor, and the
// saved values apply after mount. Classic has one palette, so the shared palette cookie is left
// as Reborn wrote it.
import { createContext } from "svelte";
import {
  readDateTimeFormatPreferences,
  renewDateTimeFormatCookies,
  setDateTimeFormatContext,
  type DateFormatPreference,
  type TimeFormatPreference
} from "@platform/ui-shell/date-time-format";
import {
  loadSharedTheme,
  readCookie,
  readDocumentCookie,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_THEME_MODE_COOKIE_NAME,
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import type { ThemeMode } from "@platform/ui-shell/theme-controls";
import {
  DEFAULT_PRIMARY_REGION,
  normalizePrimaryRegion,
  type SupportedRegion
} from "#lib/region-selection.svelte.js";
import { DEFAULT_CLASSIC_LOCALE, type ClassicLocale } from "#classic/i18n/locales.js";

export type { ThemeMode };
export type ResolvedTheme = "light" | "dark";

// Reborn's older localStorage keys; `loadSharedTheme` migrates them into the shared cookies.
const LEGACY_THEME_STORAGE_KEYS = {
  name: "media_lab_site_theme_name",
  mode: "media_lab_site_theme_mode"
} as const;

const matches = (query: string): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia(query).matches;

export const resolveThemeMode = (mode: ThemeMode): ResolvedTheme =>
  mode === "auto" ? (matches("(prefers-color-scheme: dark)") ? "dark" : "light") : mode;

/** The region saved by any site, or the default. */
export const readSavedRegion = (): SupportedRegion =>
  normalizePrimaryRegion(readCookie(readDocumentCookie(), SHARED_PREFERRED_REGION_COOKIE_NAME));

export type ClassicSettingsOptions = {
  cookieDomain?: string;
  /** Activates a language; the root layout reloads the UI text in it. */
  onUiLocaleChange: (locale: ClassicLocale) => Promise<void>;
};

export class ClassicSettings {
  themeMode = $state<ThemeMode>("auto");
  resolvedTheme = $state<ResolvedTheme>("light");
  /** The chosen language; English until the root layout has activated the visitor's. */
  uiLocale = $state<ClassicLocale>(DEFAULT_CLASSIC_LOCALE);
  preferredRegion = $state<SupportedRegion>(DEFAULT_PRIMARY_REGION);

  /** Mutable in place; Reborn components read it through `getDateTimeFormatContext()`. */
  dateTimeFormat = $state<{ timeFormat: TimeFormatPreference; dateFormat: DateFormatPreference }>({
    timeFormat: "auto",
    dateFormat: "auto"
  });

  readonly #cookieDomain: string | undefined;
  readonly #onUiLocaleChange: ClassicSettingsOptions["onUiLocaleChange"];

  constructor(options: ClassicSettingsOptions) {
    this.#cookieDomain = options.cookieDomain;
    this.#onUiLocaleChange = options.onUiLocaleChange;
  }

  /** Reads the saved values and follows system changes; returns the cleanup. */
  init = (): (() => void) => {
    this.themeMode = loadSharedTheme(LEGACY_THEME_STORAGE_KEYS, this.#cookieDomain).mode;
    this.#applyTheme();
    this.preferredRegion = readSavedRegion();
    Object.assign(
      this.dateTimeFormat,
      readDateTimeFormatPreferences((name) => readCookie(readDocumentCookie(), name))
    );
    renewDateTimeFormatCookies(this.#cookieDomain);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemTheme = (): void => {
      if (this.themeMode === "auto") this.#applyTheme();
    };
    media.addEventListener("change", onSystemTheme);
    return () => media.removeEventListener("change", onSystemTheme);
  };

  setThemeMode = (mode: ThemeMode): void => {
    this.themeMode = mode;
    this.#applyTheme();
    writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, mode, this.#cookieDomain);
  };

  /** Saves the language and shows the page in it; a failure is logged, the page stays usable. */
  setUiLocale = async (locale: ClassicLocale): Promise<void> => {
    if (locale === this.uiLocale) return;
    writeSharedSettingCookie(SHARED_UI_LOCALE_COOKIE_NAME, locale, this.#cookieDomain);
    try {
      await this.#onUiLocaleChange(locale);
    } catch (error: unknown) {
      console.error("classic: failed to switch the interface language", error);
    }
  };

  setPreferredRegion = (region: SupportedRegion): void => {
    this.preferredRegion = normalizePrimaryRegion(region);
    writeSharedSettingCookie(
      SHARED_PREFERRED_REGION_COOKIE_NAME,
      this.preferredRegion,
      this.#cookieDomain
    );
  };

  #applyTheme(): void {
    this.resolvedTheme = resolveThemeMode(this.themeMode);
    document.documentElement.classList.toggle("dark", this.resolvedTheme === "dark");
  }
}

const [getClassicSettingsContext, setClassicSettingsContext] = createContext<ClassicSettings>();

/** Root layout only: provides the settings, and the parts Reborn components read. */
export const setClassicSettings = (settings: ClassicSettings): ClassicSettings => {
  setClassicSettingsContext(settings);
  setDateTimeFormatContext(settings.dateTimeFormat);
  return settings;
};

export const getClassicSettings = (): ClassicSettings => getClassicSettingsContext();
