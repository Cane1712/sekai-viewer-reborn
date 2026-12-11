import { getContext, setContext } from "svelte";
import {
  migrateSharedSettingCookie,
  SHARED_DATE_FORMAT_COOKIE_NAME,
  SHARED_TIME_FORMAT_COOKIE_NAME,
  writeSharedSettingCookie
} from "./shared-settings";

/**
 * Date and time display shared by every site. `auto` follows the interface language, exactly as
 * `Intl.DateTimeFormat(locale, options)` does; an explicit choice sets the hour cycle or prints
 * the date as numbers in the chosen order. Preferences are always passed in, never kept here, so
 * a server never mixes up two requests.
 */
export const timeFormatPreferences = ["auto", "12", "24"] as const;
export const dateFormatPreferences = ["auto", "ymd", "mdy", "dmy"] as const;

export type TimeFormatPreference = (typeof timeFormatPreferences)[number];
export type DateFormatPreference = (typeof dateFormatPreferences)[number];

export type DateTimeFormatPreferences = {
  readonly timeFormat: TimeFormatPreference;
  readonly dateFormat: DateFormatPreference;
};

export const DEFAULT_DATE_TIME_FORMAT_PREFERENCES: DateTimeFormatPreferences = Object.freeze({
  timeFormat: "auto",
  dateFormat: "auto"
});

export const parseTimeFormatPreference = (value: string): TimeFormatPreference | null =>
  (timeFormatPreferences as readonly string[]).includes(value)
    ? (value as TimeFormatPreference)
    : null;

export const parseDateFormatPreference = (value: string): DateFormatPreference | null =>
  (dateFormatPreferences as readonly string[]).includes(value)
    ? (value as DateFormatPreference)
    : null;

/**
 * Reads both preferences through a cookie getter, such as SvelteKit's `cookies.get` in a server
 * load; a missing or unknown value is `auto`.
 */
export const readDateTimeFormatPreferences = (
  getCookie: (name: string) => string | null | undefined
): DateTimeFormatPreferences => {
  const time = getCookie(SHARED_TIME_FORMAT_COOKIE_NAME);
  const date = getCookie(SHARED_DATE_FORMAT_COOKIE_NAME);
  return {
    timeFormat: (time == null ? null : parseTimeFormatPreference(time)) ?? "auto",
    dateFormat: (date == null ? null : parseDateFormatPreference(date)) ?? "auto"
  };
};

/** Saves the time format to the cookie shared by every site. */
export const saveTimeFormatPreference = (
  value: TimeFormatPreference,
  domain: string | null | undefined
): void => writeSharedSettingCookie(SHARED_TIME_FORMAT_COOKIE_NAME, value, domain);

/** Saves the date format to the cookie shared by every site. */
export const saveDateFormatPreference = (
  value: DateFormatPreference,
  domain: string | null | undefined
): void => writeSharedSettingCookie(SHARED_DATE_FORMAT_COOKIE_NAME, value, domain);

/** Writes valid saved preferences back in the browser, which renews their one-year lifetime. */
export const renewDateTimeFormatCookies = (domain: string | null | undefined): void => {
  migrateSharedSettingCookie(
    SHARED_TIME_FORMAT_COOKIE_NAME,
    null,
    parseTimeFormatPreference,
    domain
  );
  migrateSharedSettingCookie(
    SHARED_DATE_FORMAT_COOKIE_NAME,
    null,
    parseDateFormatPreference,
    domain
  );
};

export type DateTimeFormatter = {
  readonly format: (value: Date | number) => string;
};

/** A date style, or both month and day: the dates a numeric order can rewrite without loss. */
const hasMonthAndDay = (options: Intl.DateTimeFormatOptions): boolean =>
  options.dateStyle !== undefined || (options.month !== undefined && options.day !== undefined);

const hasTimeFields = (options: Intl.DateTimeFormatOptions): boolean =>
  options.timeStyle !== undefined ||
  options.hour !== undefined ||
  options.minute !== undefined ||
  options.second !== undefined;

/** The options with the chosen hour cycle; unchanged for `auto` or without an hour. */
const withHourCycle = (
  options: Intl.DateTimeFormatOptions,
  timeFormat: TimeFormatPreference
): Intl.DateTimeFormatOptions => {
  if (timeFormat === "auto" || !hasTimeFields(options)) return options;
  const rest = { ...options };
  delete rest.hour12;
  delete rest.hourCycle;
  // `h23` rather than `hour12: false`, which some engines print as `24:05`.
  return timeFormat === "12" ? { ...rest, hour12: true } : { ...rest, hourCycle: "h23" };
};

// The caller's hour cycle is kept, so it still applies under an `auto` time format.
const TIME_OPTION_KEYS = [
  "timeStyle",
  "hour12",
  "hourCycle",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "dayPeriod",
  "timeZoneName"
] as const satisfies readonly (keyof Intl.DateTimeFormatOptions)[];

const pickTimeOptions = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions =>
  Object.fromEntries(
    TIME_OPTION_KEYS.filter((key) => options[key] !== undefined).map((key) => [key, options[key]])
  );

type NumericDateParts = { year: string; month: string; day: string };

const joinDate = ({ year, month, day }: NumericDateParts, order: DateFormatPreference): string => {
  if (order === "ymd") return [year, month, day].filter(Boolean).join("-");
  const monthDay = order === "mdy" ? [month, day] : [day, month];
  return [...monthDay, year].filter(Boolean).join("/");
};

/**
 * The date as numbers in the chosen order, then any time. A date that shows the year today keeps
 * it; a month/day date stays without one. Digits follow the locale's numbering system.
 */
const createNumericDateFormatter = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
  preferences: DateTimeFormatPreferences
): DateTimeFormatter => {
  const { timeZone } = options;
  const showYear = options.dateStyle !== undefined || options.year !== undefined;
  const dateParts = new Intl.DateTimeFormat(locale, {
    timeZone,
    ...(showYear ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit"
  });
  const weekday =
    options.weekday === undefined
      ? null
      : new Intl.DateTimeFormat(locale, { timeZone, weekday: options.weekday });
  const time = hasTimeFields(options)
    ? new Intl.DateTimeFormat(
        locale,
        withHourCycle({ timeZone, ...pickTimeOptions(options) }, preferences.timeFormat)
      )
    : null;

  return {
    format: (value) => {
      const parts: NumericDateParts = { year: "", month: "", day: "" };
      for (const part of dateParts.formatToParts(value)) {
        if (part.type === "year" || part.type === "month" || part.type === "day") {
          parts[part.type] = part.value;
        }
      }
      return [weekday?.format(value), joinDate(parts, preferences.dateFormat), time?.format(value)]
        .filter(Boolean)
        .join(" ");
    }
  };
};

const createFormatter = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
  preferences: DateTimeFormatPreferences
): DateTimeFormatter =>
  preferences.dateFormat !== "auto" && hasMonthAndDay(options)
    ? createNumericDateFormatter(locale, options, preferences)
    : new Intl.DateTimeFormat(locale, withHourCycle(options, preferences.timeFormat));

const MAX_CACHED_FORMATTERS = 200;
const formatterCache = new Map<string, DateTimeFormatter>();

/**
 * A formatter for `options` in `locale` under the preferences, cached so a ticking clock never
 * rebuilds one. The cache holds formatters only, never a preference.
 */
export const getDateTimeFormatter = (
  locale: string,
  preferences: DateTimeFormatPreferences,
  options: Intl.DateTimeFormatOptions
): DateTimeFormatter => {
  // A snapshot: the caller's object may read live state that changes after this call.
  const { timeFormat, dateFormat } = preferences;
  const cacheKey = JSON.stringify([locale, timeFormat, dateFormat, options]);
  const cached = formatterCache.get(cacheKey);
  if (cached) return cached;

  const formatter = createFormatter(locale, options, { timeFormat, dateFormat });
  if (formatterCache.size >= MAX_CACHED_FORMATTERS) {
    const oldest = formatterCache.keys().next().value;
    if (oldest !== undefined) formatterCache.delete(oldest);
  }
  formatterCache.set(cacheKey, formatter);
  return formatter;
};

/** Formats one date; see `getDateTimeFormatter`. */
export const formatDateTime = (
  value: Date | number,
  locale: string,
  preferences: DateTimeFormatPreferences,
  options: Intl.DateTimeFormatOptions
): string => getDateTimeFormatter(locale, preferences, options).format(value);

/** The fixed date a settings option shows; its day is above 12, so the order reads at a glance. */
const SAMPLE_DATE_MS = Date.UTC(2026, 11, 31, 12);

/** A sample date in a date format, for the settings options; `auto` uses the locale's order. */
export const formatDateFormatSample = (dateFormat: DateFormatPreference, locale: string): string =>
  formatDateTime(
    SAMPLE_DATE_MS,
    locale,
    { timeFormat: "auto", dateFormat },
    { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" }
  );

const DATE_TIME_FORMAT_CONTEXT_KEY = Symbol("date-time-format-preferences");

/**
 * Shares the preferences with every component below the calling layout. Pass an object whose
 * fields read reactive state, so a change applies at once wherever a date is formatted.
 */
export const setDateTimeFormatContext = (preferences: DateTimeFormatPreferences): void => {
  setContext(DATE_TIME_FORMAT_CONTEXT_KEY, preferences);
};

/** The preferences set by the layout, or `auto` for both outside one (such as in a test). */
export const getDateTimeFormatContext = (): DateTimeFormatPreferences =>
  getContext<DateTimeFormatPreferences | undefined>(DATE_TIME_FORMAT_CONTEXT_KEY) ??
  DEFAULT_DATE_TIME_FORMAT_PREFERENCES;
