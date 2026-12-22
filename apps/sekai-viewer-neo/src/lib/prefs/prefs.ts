import { reminderKinds, type ReminderKind } from "#lib/reminders/reminders.js";
import {
  readCookie,
  readDocumentCookie,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_THEME_MODE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import {
  parseCustomFx,
  parseStoredLevel,
  levelFx,
  speeds,
  type MotionFx,
  type Speed,
  type StoredMotionLevel
} from "#lib/motion/fx.js";
import { regionTimeZones } from "@platform/sekai-domain";
import {
  defaultThemeChoice,
  type Accent,
  parseThemeChoice,
  serializeThemeChoice,
  type ThemeChoice
} from "#lib/theme/palette.js";

// The visitor's settings. Theme mode and region use the cookies shared with the other sites;
// "show unreleased" is this site's own cookie, since the server reads it; the theme color, motion
// and the accent are this site's own and stay in localStorage. The inline script in
// src/app.html reads the same names before first paint: keep them in step.

export const themeModes = ["auto", "light", "dark"] as const;
export type ThemeMode = (typeof themeModes)[number];

export const accents = ["rose", "coral", "amber"] as const satisfies readonly Accent[];
/** "auto" picks the accent farthest from the theme color (`autoAccent`). */
export const accentChoices = ["auto", ...accents] as const;
export type AccentChoice = (typeof accentChoices)[number];

export const regions = ["jp", "en", "tw", "kr", "cn"] as const;
export type Region = (typeof regions)[number];

/** Times show in the visitor's own time zone, or in the chosen server's (settings › Time). */
export const timeZoneModes = ["local", "server"] as const;
export type TimeZoneMode = (typeof timeZoneModes)[number];

/** How dates read (settings › Time): the interface language's way, or a fixed order. */
// Slashes (Japan, China, the US, the UK), dots (much of Europe; Korea year first), the
// characters 年月日 and ISO dashes.
export const dateFormats = [
  "auto",
  "ymd",
  "mdy",
  "dmy",
  "dmy-dot",
  "ymd-dot",
  "ymd-cjk",
  "iso"
] as const;
export type DateFormat = (typeof dateFormats)[number];

/** The clock times read in (settings › Time): the interface language's, 24-hour or 12-hour. */
export const clockModes = ["auto", "24h", "12h"] as const;
export type ClockMode = (typeof clockModes)[number];

/** The story reader's text size (settings › Appearance). */
export const storyFontSizes = ["s", "m", "l"] as const;
export type StoryFontSize = (typeof storyFontSizes)[number];

// The push reminders of settings › Reminders (src/lib/reminders).
export { reminderKinds, type ReminderKind };
export type ReminderPrefs = Readonly<Record<ReminderKind, boolean>>;

export const MOTION_STORAGE_KEY = "neo_motion";
export const CUSTOM_FX_STORAGE_KEY = "neo_fx";
export const SPEED_STORAGE_KEY = "neo_speed";
export const ACCENT_STORAGE_KEY = "neo_accent";
export const SHORTCUTS_STORAGE_KEY = "neo_shortcuts";
export const THEME_STORAGE_KEY = "neo_theme";
export const TIME_ZONE_STORAGE_KEY = "neo_time_zone";
export const DATE_FORMAT_STORAGE_KEY = "neo_date_format";
export const CLOCK_STORAGE_KEY = "neo_clock";
export const STORY_FONT_STORAGE_KEY = "neo_story_font";
export const REMINDERS_STORAGE_KEY = "neo_reminders";
export const DECLINED_REGIONS_STORAGE_KEY = "neo_declined_regions";
export const PLAYED_REGIONS_STORAGE_KEY = "neo_played_regions";
/**
 * Settings › Spoilers, as a cookie of this site only: the server reads it to ask the master API
 * for unreleased items too (`spoiler=true`).
 */
export const UNRELEASED_COOKIE_NAME = "neo_unreleased";
const UNRELEASED_MAX_AGE = 60 * 60 * 24 * 400;
/** The derived palette as CSS, so the head script can apply it before first paint. */
export const THEME_CSS_STORAGE_KEY = "neo_theme_css";

export type Prefs = {
  themeMode: ThemeMode;
  theme: ThemeChoice;
  motion: StoredMotionLevel;
  customFx: MotionFx;
  speed: Speed;
  accent: AccentChoice;
  /** Single-key shortcuts (settings › Keyboard); Ctrl K / ⌘K and Esc work either way. */
  shortcuts: boolean;
  region: Region;
  /**
   * Show what is not out on the chosen server yet (off by default): lists then include content
   * early in its data, and on a server other than JP, JP content not out there yet opens
   * without folding.
   */
  showUnreleased: boolean;
  timeZone: TimeZoneMode;
  dateFormat: DateFormat;
  clock: ClockMode;
  storyFontSize: StoryFontSize;
  reminders: ReminderPrefs;
  /**
   * The servers the visitor plays (My servers: Me's server chips, the servers reminders
   * cover); null until the first visit has asked (the welcome sheet).
   */
  playedRegions: readonly Region[] | null;
  /** Servers the visitor answered "Not now" to adding to My servers: never asked again. */
  declinedRegions: readonly Region[];
};

export const defaultPrefs: Readonly<Prefs> = {
  themeMode: "auto",
  theme: defaultThemeChoice,
  motion: "auto",
  customFx: levelFx.standard,
  speed: "normal",
  accent: "auto",
  shortcuts: true,
  region: "jp",
  showUnreleased: false,
  timeZone: "local",
  dateFormat: "auto",
  clock: "auto",
  storyFontSize: "m",
  reminders: { eventStart: true, eventEnd: true, birthday: true, oshiCard: false, live: false },
  playedRegions: null,
  declinedRegions: []
};

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : fallback;

/** The stored reminder switches; a missing or unknown one keeps its default. */
const parseReminders = (raw: string | null): ReminderPrefs => {
  let stored: unknown;
  try {
    stored = raw === null ? null : JSON.parse(raw);
  } catch {
    stored = null;
  }
  const record = typeof stored === "object" && stored !== null ? stored : {};
  return Object.fromEntries(
    reminderKinds.map((kind) => {
      const value = (record as Record<string, unknown>)[kind];
      return [kind, typeof value === "boolean" ? value : defaultPrefs.reminders[kind]];
    })
  ) as ReminderPrefs;
};

/** Stored servers (reminders, played), in the order of `regions`; none or nothing valid is null. */
const parseRegionList = (raw: string | null): readonly Region[] | null => {
  let stored: unknown;
  try {
    stored = raw === null ? null : JSON.parse(raw);
  } catch {
    stored = null;
  }
  if (!Array.isArray(stored)) return null;
  const chosen = regions.filter((region) => stored.includes(region));
  return chosen.length > 0 ? chosen : null;
};

/** The servers the visitor plays: the saved ones, or (before the first visit saved them) the
 * server in use. */
export const playedRegionsFor = (
  prefs: Pick<Prefs, "region" | "playedRegions">
): readonly Region[] => prefs.playedRegions ?? [prefs.region];

/**
 * Whether marking something on `region` should ask to add it to My servers: the first visit
 * has saved them, `region` is not among them, and the visitor has not said "Not now" to it.
 */
export const shouldAskToAdd = (
  prefs: Pick<Prefs, "playedRegions" | "declinedRegions">,
  region: Region
): boolean =>
  prefs.playedRegions !== null &&
  !prefs.playedRegions.includes(region) &&
  !prefs.declinedRegions.includes(region);

/** `played` with `region` added or taken out, in the order of `regions`; one always stays. */
export const togglePlayedRegion = (
  played: readonly Region[],
  region: Region
): readonly Region[] => {
  const next = regions.filter((each) => (each === region) !== played.includes(each));
  return next.length > 0 ? next : played;
};

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const writeStorage = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in privacy-restricted contexts; the setting then lasts the visit.
  }
};

/** The saved settings in the browser, each falling back to its default. */
export const readPrefs = (): Prefs => {
  const cookie = readDocumentCookie();
  return {
    themeMode: pick(
      themeModes,
      readCookie(cookie, SHARED_THEME_MODE_COOKIE_NAME),
      defaultPrefs.themeMode
    ),
    theme: parseThemeChoice(readStorage(THEME_STORAGE_KEY)),
    motion: parseStoredLevel(readStorage(MOTION_STORAGE_KEY)),
    customFx: parseCustomFx(readStorage(CUSTOM_FX_STORAGE_KEY)),
    speed: pick(speeds, readStorage(SPEED_STORAGE_KEY), defaultPrefs.speed),
    accent: pick(accentChoices, readStorage(ACCENT_STORAGE_KEY), defaultPrefs.accent),
    shortcuts: readStorage(SHORTCUTS_STORAGE_KEY) !== "off",
    region: pick(
      regions,
      readCookie(cookie, SHARED_PREFERRED_REGION_COOKIE_NAME),
      defaultPrefs.region
    ),
    showUnreleased: readCookie(cookie, UNRELEASED_COOKIE_NAME) === "on",
    timeZone: pick(timeZoneModes, readStorage(TIME_ZONE_STORAGE_KEY), defaultPrefs.timeZone),
    dateFormat: pick(dateFormats, readStorage(DATE_FORMAT_STORAGE_KEY), defaultPrefs.dateFormat),
    clock: pick(clockModes, readStorage(CLOCK_STORAGE_KEY), defaultPrefs.clock),
    storyFontSize: pick(
      storyFontSizes,
      readStorage(STORY_FONT_STORAGE_KEY),
      defaultPrefs.storyFontSize
    ),
    reminders: parseReminders(readStorage(REMINDERS_STORAGE_KEY)),
    playedRegions: parseRegionList(readStorage(PLAYED_REGIONS_STORAGE_KEY)),
    declinedRegions: parseRegionList(readStorage(DECLINED_REGIONS_STORAGE_KEY)) ?? []
  };
};

const writeUnreleasedCookie = (on: boolean): void => {
  try {
    document.cookie = on
      ? `${UNRELEASED_COOKIE_NAME}=on; Path=/; Max-Age=${UNRELEASED_MAX_AGE}; SameSite=Lax`
      : `${UNRELEASED_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // Cookies can be unavailable in privacy-restricted contexts; the setting then lasts the visit.
  }
};

export const savePref = <K extends keyof Prefs>(
  key: K,
  value: Prefs[K],
  cookieDomain: string
): void => {
  switch (key) {
    case "themeMode":
      writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, value as string, cookieDomain);
      break;
    case "region":
      writeSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, value as string, cookieDomain);
      break;
    case "theme":
      writeStorage(THEME_STORAGE_KEY, serializeThemeChoice(value as ThemeChoice));
      break;
    case "motion":
      writeStorage(MOTION_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
    case "customFx":
      writeStorage(CUSTOM_FX_STORAGE_KEY, JSON.stringify(value));
      break;
    case "speed":
      writeStorage(SPEED_STORAGE_KEY, value as string);
      break;
    case "shortcuts":
      writeStorage(SHORTCUTS_STORAGE_KEY, value === false ? "off" : null);
      break;
    case "accent":
      writeStorage(ACCENT_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
    case "showUnreleased":
      writeUnreleasedCookie(value === true);
      break;
    case "timeZone":
      writeStorage(TIME_ZONE_STORAGE_KEY, value === "local" ? null : (value as string));
      break;
    case "dateFormat":
      writeStorage(DATE_FORMAT_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
    case "clock":
      writeStorage(CLOCK_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
    case "storyFontSize":
      writeStorage(STORY_FONT_STORAGE_KEY, value === "m" ? null : (value as string));
      break;
    case "reminders":
      writeStorage(
        REMINDERS_STORAGE_KEY,
        samePref(value, defaultPrefs.reminders) ? null : JSON.stringify(value)
      );
      break;
    case "playedRegions":
      writeStorage(PLAYED_REGIONS_STORAGE_KEY, value === null ? null : JSON.stringify(value));
      break;
    case "declinedRegions":
      writeStorage(
        DECLINED_REGIONS_STORAGE_KEY,
        (value as readonly Region[]).length === 0 ? null : JSON.stringify(value)
      );
      break;
  }
};

/** Whether two values of a setting are the same (settings that are objects compare by value). */
export const samePref = (left: unknown, right: unknown): boolean =>
  left === right || JSON.stringify(left) === JSON.stringify(right);

/**
 * How many settings differ from the defaults, as settings › Restore defaults counts them. Each
 * reminder counts on its own; the custom effects count only while the level is Custom (they do
 * nothing otherwise).
 */
export const changedPrefCount = (prefs: Prefs): number =>
  (Object.keys(defaultPrefs) as (keyof Prefs)[]).reduce((count, key) => {
    if (key === "reminders") {
      return (
        count +
        reminderKinds.filter((kind) => prefs.reminders[kind] !== defaultPrefs.reminders[kind])
          .length
      );
    }
    if (key === "customFx" && prefs.motion !== "custom") return count;
    // My servers is not a setting Restore defaults resets (prefs.svelte.ts).
    if (key === "playedRegions" || key === "declinedRegions") return count;
    return count + (samePref(prefs[key], defaultPrefs[key]) ? 0 : 1);
  }, 0);

/**
 * The IANA time zone times are shown in: undefined for the visitor's own (Intl's default), or the
 * chosen server's (settings › Time). Pass it as `timeZone` to `Intl.DateTimeFormat`.
 */
export const timeZoneFor = (prefs: Pick<Prefs, "timeZone" | "region">): string | undefined =>
  prefs.timeZone === "server" ? regionTimeZones[prefs.region] : undefined;

/** The reader's text size in pixels for each setting. */
export const storyFontPx: Readonly<Record<StoryFontSize, number>> = { s: 14, m: 16, l: 19 };

/** The settings that differ from the defaults, as their storage keys and values (backups). */
export const settingStorageKeys = [
  MOTION_STORAGE_KEY,
  CUSTOM_FX_STORAGE_KEY,
  SPEED_STORAGE_KEY,
  ACCENT_STORAGE_KEY,
  SHORTCUTS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  TIME_ZONE_STORAGE_KEY,
  DATE_FORMAT_STORAGE_KEY,
  CLOCK_STORAGE_KEY,
  STORY_FONT_STORAGE_KEY,
  REMINDERS_STORAGE_KEY,
  PLAYED_REGIONS_STORAGE_KEY,
  DECLINED_REGIONS_STORAGE_KEY
] as const;

/**
 * The settings that follow a signed-in account (DESIGN.md › Account): the visitor's answers about
 * their games and how times and stories read. Look, motion, speed and shortcuts stay per device.
 */
export const syncedPrefKeys: readonly (keyof Prefs)[] = [
  "timeZone",
  "dateFormat",
  "clock",
  "storyFontSize",
  "reminders",
  "playedRegions",
  "declinedRegions"
];

/** The storage keys of `syncedPrefKeys`. */
export const syncedSettingStorageKeys: readonly string[] = [
  TIME_ZONE_STORAGE_KEY,
  DATE_FORMAT_STORAGE_KEY,
  CLOCK_STORAGE_KEY,
  STORY_FONT_STORAGE_KEY,
  REMINDERS_STORAGE_KEY,
  PLAYED_REGIONS_STORAGE_KEY,
  DECLINED_REGIONS_STORAGE_KEY
];

/** When a synced setting last changed on this device (epoch ms), for the account sync. */
export const SETTINGS_STAMP_STORAGE_KEY = "neo_settings_at";

/** Whether the page renders dark for `mode` and the system preference. */
export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === "dark" || (mode === "auto" && systemDark);
