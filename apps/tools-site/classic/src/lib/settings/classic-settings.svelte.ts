// Nothing here runs on the server: every page is the same for every visitor, and the saved
// values apply after mount. They live in the cookies Reborn uses, so a visitor keeps their
// choices across sites and skins.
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
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import type { ThemeMode } from "@platform/ui-shell/theme-controls";
import { migrateUiLocaleCookie } from "#lib/i18n/region.js";
import { normalizeRegion, type SupportedRegion } from "#lib/regions.js";
import { LEGACY_THEME_STORAGE_KEYS } from "#lib/theme.js";
import { DEFAULT_CLASSIC_LOCALE, type ClassicLocale } from "#classic/i18n/locales.js";

export type { ThemeMode };
export type ResolvedTheme = "light" | "dark";

export const DEFAULT_REGION: SupportedRegion = "jp";

const matches = (query: string): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia(query).matches;

export const resolveThemeMode = (mode: ThemeMode): ResolvedTheme =>
  mode === "auto" ? (matches("(prefers-color-scheme: dark)") ? "dark" : "light") : mode;

/** The region saved on any site; JP when none is saved. */
export const readSavedRegion = (): SupportedRegion =>
  normalizeRegion(
    readCookie(readDocumentCookie(), SHARED_PREFERRED_REGION_COOKIE_NAME),
    DEFAULT_REGION
  );

export type ClassicSettingsOptions = {
  cookieDomain?: string;
};

export class ClassicSettings {
  themeMode = $state<ThemeMode>("auto");
  resolvedTheme = $state<ResolvedTheme>("light");
  /** English until the root layout has activated the visitor's language. */
  uiLocale = $state<ClassicLocale>(DEFAULT_CLASSIC_LOCALE);
  preferredRegion = $state<SupportedRegion>(DEFAULT_REGION);
  loaded = $state(false);

  /** Mutable in place; Reborn components read it through `getDateTimeFormatContext()`. */
  dateTimeFormat = $state<{ timeFormat: TimeFormatPreference; dateFormat: DateFormatPreference }>({
    timeFormat: "auto",
    dateFormat: "auto"
  });

  readonly #cookieDomain: string | undefined;

  constructor(options: ClassicSettingsOptions) {
    this.#cookieDomain = options.cookieDomain;
  }

  /** Returns the cleanup for the system theme listener. */
  init = (): (() => void) => {
    migrateUiLocaleCookie();
    this.themeMode = loadSharedTheme(LEGACY_THEME_STORAGE_KEYS, this.#cookieDomain).mode;
    this.#applyTheme();
    this.preferredRegion = readSavedRegion();
    Object.assign(
      this.dateTimeFormat,
      readDateTimeFormatPreferences((name) => readCookie(readDocumentCookie(), name))
    );
    renewDateTimeFormatCookies(this.#cookieDomain);
    this.loaded = true;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemTheme = (): void => {
      if (this.themeMode === "auto") this.#applyTheme();
    };
    media.addEventListener("change", onSystemTheme);
    return () => media.removeEventListener("change", onSystemTheme);
  };

  setPreferredRegion = (region: SupportedRegion): void => {
    this.preferredRegion = normalizeRegion(region, DEFAULT_REGION);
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
