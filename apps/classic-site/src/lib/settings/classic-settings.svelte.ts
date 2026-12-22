// The visitor's settings. Nothing here runs on the server, since every page is the same for every
// visitor; saved values apply after mount (app.html applies mode and drawer before first paint).
// Values are saved where the Reborn skin saves them, so choices carry across both skins; the
// shared palette cookie is left alone because this skin has one palette.
import { createContext } from "svelte";
import {
  readDateTimeFormatPreferences,
  renewDateTimeFormatCookies,
  saveDateFormatPreference,
  saveTimeFormatPreference,
  setDateTimeFormatContext,
  type DateFormatPreference,
  type TimeFormatPreference
} from "@platform/ui-shell/date-time-format";
import {
  loadSharedTheme,
  readCookie,
  readDocumentCookie,
  SHARED_THEME_MODE_COOKIE_NAME,
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import type { ThemeMode } from "@platform/ui-shell/theme-controls";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import {
  DEFAULT_REGION,
  normalizeRegion,
  persistPreferredRegion,
  PREFERRED_REGION_CHANGE_EVENT,
  PREFERRED_REGION_STORAGE_KEY,
  readRequestPreferredRegion,
  resolvePreferredRegion
} from "#content/lib/i18n/region.js";
import {
  setContentDisplaySettings,
  type ContentDisplaySettingsState
} from "#content/lib/settings/content-display.js";
import { DEFAULT_CLASSIC_LOCALE, type ClassicLocale } from "#classic/i18n/locales.js";
import { updateLegacySetting } from "#classic/legacy-viewer/saved-settings.js";

export type { ThemeMode };
export type ResolvedTheme = "light" | "dark";

export const CONTENT_DISPLAY_STORAGE_KEY = "content_site_content_display_settings";
// Reborn's older localStorage keys; `loadSharedTheme` migrates them into the shared cookies.
export const LEGACY_THEME_STORAGE_KEYS = {
  name: "content_site_theme_name",
  mode: "content_site_theme_mode"
} as const;

const matches = (query: string): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia(query).matches;

export const defaultContentDisplaySettings = (): ContentDisplaySettingsState => ({
  showSpoilerContent: false,
  mosaickedSpoilerContent: true,
  lowMotionMode: matches("(prefers-reduced-motion: reduce)"),
  ongoingFirst: true
});

/** The saved content display settings; defaults for anything missing or unreadable. */
export const readContentDisplaySettings = (): ContentDisplaySettingsState => {
  const defaults = defaultContentDisplaySettings();
  try {
    const stored = localStorage.getItem(CONTENT_DISPLAY_STORAGE_KEY);
    if (!stored) return defaults;
    const parsed = JSON.parse(stored) as Partial<ContentDisplaySettingsState>;
    return {
      showSpoilerContent: parsed.showSpoilerContent === true,
      mosaickedSpoilerContent: parsed.mosaickedSpoilerContent !== false,
      lowMotionMode:
        typeof parsed.lowMotionMode === "boolean" ? parsed.lowMotionMode : defaults.lowMotionMode,
      ongoingFirst:
        typeof parsed.ongoingFirst === "boolean" ? parsed.ongoingFirst : defaults.ongoingFirst
    };
  } catch {
    // Storage can be unavailable, or hold a value in an older shape.
    return defaults;
  }
};

const writeContentDisplaySettings = (settings: ContentDisplaySettingsState): void => {
  try {
    localStorage.setItem(CONTENT_DISPLAY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
  }
};

export const resolveThemeMode = (mode: ThemeMode): ResolvedTheme =>
  mode === "auto" ? (matches("(prefers-color-scheme: dark)") ? "dark" : "light") : mode;

export type ClassicSettingsOptions = {
  cookieDomain?: string;
  /** Activates a language; the root layout reloads the UI text in it. */
  onUiLocaleChange: (locale: ClassicLocale) => Promise<void>;
};

/** The visitor's saved region in the browser, as Settings shows it. */
export const readSavedRegion = (): SupportedRegion => {
  try {
    return resolvePreferredRegion();
  } catch {
    // Storage is unavailable; the region cookies can still be read.
    return (
      readRequestPreferredRegion({
        get: (name) => readCookie(readDocumentCookie(), name) ?? undefined
      }) ?? DEFAULT_REGION
    );
  }
};

export class ClassicSettings {
  themeMode = $state<ThemeMode>("auto");
  resolvedTheme = $state<ResolvedTheme>("light");
  /** The chosen language; English until the root layout has activated the visitor's. */
  uiLocale = $state<ClassicLocale>(DEFAULT_CLASSIC_LOCALE);
  preferredRegion = $state<SupportedRegion>(DEFAULT_REGION);
  /** Mutable in place; Reborn components read it through `getContentDisplaySettings()`. */
  contentDisplay = $state<ContentDisplaySettingsState>({
    showSpoilerContent: false,
    mosaickedSpoilerContent: true,
    lowMotionMode: false,
    ongoingFirst: true
  });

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

  /** Reads the saved values and follows system and cross-tab changes; returns the cleanup. */
  init = (): (() => void) => {
    this.themeMode = loadSharedTheme(LEGACY_THEME_STORAGE_KEYS, this.#cookieDomain).mode;
    this.#applyTheme();
    this.preferredRegion = readSavedRegion();
    Object.assign(this.contentDisplay, readContentDisplaySettings());
    this.#applyMotion();
    Object.assign(
      this.dateTimeFormat,
      readDateTimeFormatPreferences((name) => readCookie(readDocumentCookie(), name))
    );
    renewDateTimeFormatCookies(this.#cookieDomain);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemTheme = (): void => {
      if (this.themeMode === "auto") this.#applyTheme();
    };
    const onRegionChange = (event: Event): void => {
      this.preferredRegion = normalizeRegion(
        (event as CustomEvent<SupportedRegion>).detail,
        DEFAULT_REGION
      );
    };
    const onStorage = (event: StorageEvent): void => {
      if (event.key === PREFERRED_REGION_STORAGE_KEY) {
        this.preferredRegion = normalizeRegion(event.newValue, DEFAULT_REGION);
      }
    };
    media.addEventListener("change", onSystemTheme);
    window.addEventListener(PREFERRED_REGION_CHANGE_EVENT, onRegionChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onSystemTheme);
      window.removeEventListener(PREFERRED_REGION_CHANGE_EVENT, onRegionChange);
      window.removeEventListener("storage", onStorage);
    };
  };

  setThemeMode = (mode: ThemeMode): void => {
    this.themeMode = mode;
    this.#applyTheme();
    writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, mode, this.#cookieDomain);
    updateLegacySetting("displayMode", mode);
  };

  /** Saves the language and shows the page in it; a failure is logged, the page stays usable. */
  setUiLocale = async (locale: ClassicLocale): Promise<void> => {
    if (locale === this.uiLocale) return;
    writeSharedSettingCookie(SHARED_UI_LOCALE_COOKIE_NAME, locale, this.#cookieDomain);
    updateLegacySetting("lang", locale);
    try {
      await this.#onUiLocaleChange(locale);
    } catch (error: unknown) {
      console.error("classic: failed to switch the interface language", error);
    }
  };

  setPreferredRegion = (region: SupportedRegion): void => {
    this.preferredRegion = normalizeRegion(region, DEFAULT_REGION);
    try {
      persistPreferredRegion(this.preferredRegion);
    } catch {
      // Storage can be unavailable; the value still applies to this tab.
    }
  };

  setTimeFormat = (value: TimeFormatPreference): void => {
    this.dateTimeFormat.timeFormat = value;
    saveTimeFormatPreference(value, this.#cookieDomain);
  };

  setDateFormat = (value: DateFormatPreference): void => {
    this.dateTimeFormat.dateFormat = value;
    saveDateFormatPreference(value, this.#cookieDomain);
  };

  setContentDisplay = (patch: Partial<ContentDisplaySettingsState>): void => {
    Object.assign(this.contentDisplay, patch);
    if (patch.lowMotionMode !== undefined) this.#applyMotion();
    writeContentDisplaySettings(this.contentDisplay);
  };

  #applyTheme(): void {
    this.resolvedTheme = resolveThemeMode(this.themeMode);
    document.documentElement.classList.toggle("dark", this.resolvedTheme === "dark");
  }

  #applyMotion(): void {
    document.documentElement.toggleAttribute("data-low-motion", this.contentDisplay.lowMotionMode);
  }
}

const [getClassicSettingsContext, setClassicSettingsContext] = createContext<ClassicSettings>();

/** Root layout only: provides the settings, and the parts Reborn components read. */
export const setClassicSettings = (settings: ClassicSettings): ClassicSettings => {
  setClassicSettingsContext(settings);
  setContentDisplaySettings(settings.contentDisplay);
  setDateTimeFormatContext(settings.dateTimeFormat);
  return settings;
};

export const getClassicSettings = (): ClassicSettings => getClassicSettingsContext();
