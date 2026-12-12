import {
  getGameCharacterColor,
  type CharacterColorCode,
  type GameCharacterColorId
} from "./character-colors";

/** The six Virtual Singer palettes, in the game's character order; `miku` is the default. */
export const themeNames = ["miku", "rin", "len", "luka", "meiko", "kaito"] as const;
export const themeModes = ["auto", "light", "dark"] as const;

export type ThemeName = (typeof themeNames)[number];
export type ThemeMode = (typeof themeModes)[number];

export const DEFAULT_THEME_NAME: ThemeName = "miku";

/** Iconify icon for each colour mode; every app registers these `mdi:*` icons. */
export const themeModeIcons: Readonly<Record<ThemeMode, string>> = Object.freeze({
  auto: "mdi:brightness-auto",
  light: "mdi:white-balance-sunny",
  dark: "mdi:weather-night"
});

/** The game character whose colour code is each palette's primary colour. */
export const themeCharacterIds = {
  miku: 21,
  rin: 22,
  len: 23,
  luka: 24,
  meiko: 25,
  kaito: 26
} as const satisfies Record<ThemeName, GameCharacterColorId>;

/**
 * Palette names saved by earlier releases, read as the Virtual Singer palette nearest in hue.
 * Keep `app.html` in every app in step: its inline script applies the palette before paint.
 */
export const legacyThemeNames: Readonly<Record<string, ThemeName>> = Object.freeze({
  default: "miku",
  mint: "miku",
  sakura: "luka"
});

export const isThemeName = (value: string): value is ThemeName =>
  themeNames.includes(value as ThemeName);
export const isThemeMode = (value: string): value is ThemeMode =>
  themeModes.includes(value as ThemeMode);

/** A palette name, or a legacy name read as its successor; `null` for anything else. */
export const parseThemeName = (value: string): ThemeName | null => {
  if (isThemeName(value)) return value;
  return Object.hasOwn(legacyThemeNames, value) ? legacyThemeNames[value]! : null;
};

/** The game colour code a palette is named after. */
export const getThemeColor = (name: ThemeName): CharacterColorCode =>
  getGameCharacterColor(themeCharacterIds[name]);

export type ResolvedTheme = "light" | "dark";

export const normalizeThemeMode = (value: string | null): ThemeMode =>
  value !== null && isThemeMode(value) ? value : "auto";

export const normalizeThemeName = (value: string | null): ThemeName =>
  (value === null ? null : parseThemeName(value)) ?? DEFAULT_THEME_NAME;

export const resolveThemeMode = (mode: ThemeMode, systemTheme: ResolvedTheme): ResolvedTheme =>
  mode === "auto" ? systemTheme : mode;

export const applyDocumentTheme = (
  documentElement: HTMLElement,
  name: ThemeName,
  mode: ThemeMode,
  systemTheme: ResolvedTheme
): ResolvedTheme => {
  const resolvedTheme = resolveThemeMode(mode, systemTheme);
  documentElement.dataset.theme = name;
  documentElement.classList.toggle("dark", resolvedTheme === "dark");
  return resolvedTheme;
};
