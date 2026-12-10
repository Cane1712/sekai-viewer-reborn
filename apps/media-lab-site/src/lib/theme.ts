import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import {
  loadSharedTheme,
  saveSharedTheme,
  type LegacyThemeStorageKeys
} from "@platform/ui-shell/shared-settings";
import type { ThemeMode, ThemeName } from "@platform/ui-shell/theme-controls";

export {
  applyDocumentTheme,
  normalizeThemeMode,
  normalizeThemeName,
  resolveThemeMode,
  type ResolvedTheme,
  type ThemeMode,
  type ThemeName
} from "@platform/ui-shell/theme-controls";

/** The localStorage keys this site used before the shared theme cookies; read once to migrate. */
export const LEGACY_THEME_STORAGE_KEYS: LegacyThemeStorageKeys = {
  name: "media_lab_site_theme_name",
  mode: "media_lab_site_theme_mode"
};

/** The theme shared by every site, migrating this site's legacy setting on first use. */
export const loadTheme = (): { name: ThemeName; mode: ThemeMode } =>
  loadSharedTheme(LEGACY_THEME_STORAGE_KEYS, PUBLIC_SHARED_COOKIE_DOMAIN);

/** Saves the theme in the cookies shared by every site. */
export const saveTheme = (name: ThemeName, mode: ThemeMode): void =>
  saveSharedTheme(name, mode, PUBLIC_SHARED_COOKIE_DOMAIN);
