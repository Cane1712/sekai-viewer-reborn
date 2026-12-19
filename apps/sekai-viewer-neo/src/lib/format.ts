// Numbers, dates and durations in the interface language. Dates and times show in the time zone,
// date order and clock of Settings › Time (by default the visitor's own zone, and the order and
// clock of the interface language).

import { displayFormat, displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";

/** Date and time options with the chosen time zone (or `timeZone`) and clock. */
const zoned = (
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined = displayTimeZone.current
): Intl.DateTimeFormatOptions => ({
  ...options,
  ...(timeZone ? { timeZone } : {}),
  ...(displayFormat.clock === "24h"
    ? { hourCycle: "h23" as const }
    : displayFormat.clock === "12h"
      ? { hourCycle: "h12" as const }
      : {})
});

/** The year, month and day of `time` in the chosen zone, zero-padded. */
const dateParts = (time: number, timeZone?: string) => {
  const parts = new Intl.DateTimeFormat(
    "en-US",
    zoned({ year: "numeric", month: "2-digit", day: "2-digit" }, timeZone)
  ).formatToParts(time);
  const part = (type: string): string => parts.find((each) => each.type === type)?.value ?? "";
  return { year: part("year"), month: part("month"), day: part("day") };
};

export const formatNumber = (value: number | null | undefined, locale: string): string =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(value);

/** Month and day, such as "12/14" (or "14/12" for day-first orders). */
export const formatMonthDay = (
  time: number | null | undefined,
  locale: string,
  timeZone?: string
): string => {
  if (!time) return "—";
  const order = displayFormat.date;
  if (order === "auto") {
    return new Intl.DateTimeFormat(
      locale,
      zoned({ month: "numeric", day: "numeric" }, timeZone)
    ).format(time);
  }
  const { month, day } = dateParts(time, timeZone);
  const [m, d] = [Number(month), Number(day)];
  switch (order) {
    case "iso":
      return `${month}-${day}`;
    case "dmy":
      return `${d}/${m}`;
    case "dmy-dot":
      return `${d}.${m}.`;
    case "ymd-dot":
      return `${m}.${d}`;
    case "ymd-cjk":
      return `${m}月${d}日`;
    default:
      return `${m}/${d}`;
  }
};

/** Date with the year in numbers, such as "2026/12/14". */
export const formatDate = (
  time: number | null | undefined,
  locale: string,
  timeZone?: string
): string => {
  if (!time) return "—";
  const order = displayFormat.date;
  if (order === "auto") {
    return new Intl.DateTimeFormat(
      locale,
      zoned({ year: "numeric", month: "2-digit", day: "2-digit" }, timeZone)
    ).format(time);
  }
  const { year, month, day } = dateParts(time, timeZone);
  switch (order) {
    case "ymd":
      return `${year}/${month}/${day}`;
    case "mdy":
      return `${month}/${day}/${year}`;
    case "dmy":
      return `${day}/${month}/${year}`;
    case "dmy-dot":
      return `${day}.${month}.${year}`;
    case "ymd-dot":
      return `${year}.${month}.${day}`;
    case "ymd-cjk":
      return `${year}年${Number(month)}月${Number(day)}日`;
    case "iso":
      return `${year}-${month}-${day}`;
  }
};

export const formatTime = (
  time: number | null | undefined,
  locale: string,
  timeZone?: string
): string =>
  time
    ? new Intl.DateTimeFormat(locale, zoned({ timeStyle: "short" }, timeZone)).format(time)
    : "—";

export const formatDateTime = (
  time: number | null | undefined,
  locale: string,
  timeZone?: string
): string => {
  if (!time) return "—";
  if (displayFormat.date === "auto") {
    return new Intl.DateTimeFormat(
      locale,
      zoned({ dateStyle: "medium", timeStyle: "short" }, timeZone)
    ).format(time);
  }
  return `${formatDate(time, locale, timeZone)} ${formatTime(time, locale, timeZone)}`;
};

/** How long ago `time` was, in seconds under a minute ("12 sec. ago"), then minutes, then hours. */
export const formatAgo = (time: number, now: number, locale: string): string => {
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (seconds < 60) return format.format(-seconds, "second");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return format.format(-minutes, "minute");
  return format.format(-Math.floor(minutes / 60), "hour");
};

export type Remaining = { readonly days: number; readonly clock: string; readonly past: boolean };

/** Time left until `end`: whole days and "hh:mm" of the rest. */
export const remaining = (end: number, now: number): Remaining => {
  const ms = Math.max(0, end - now);
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return {
    days,
    clock: `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`,
    past: end <= now
  };
};

/** Seconds as "m:ss". */
export const formatDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** A percentage with 2 significant digits under 0.1 %, else up to 3 (gacha rates). */
export const formatPercent = (ratio: number, locale: string): string => {
  const percent = ratio * 100;
  const digits = percent < 0.1 ? 2 : 3;
  return `${new Intl.NumberFormat(locale, { maximumSignificantDigits: digits }).format(percent)}%`;
};
