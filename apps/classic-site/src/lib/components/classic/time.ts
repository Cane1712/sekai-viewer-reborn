import {
  DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
  formatDateTime,
  type DateTimeFormatPreferences
} from "@platform/ui-shell/date-time-format";
import { toTimestampMs } from "#content/lib/time/date-time.js";

export type TimeValue = number | string | Date;

/** Milliseconds since the epoch; numbers in seconds are read as seconds. */
export const toTime = (value: TimeValue | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  return toTimestampMs(value);
};

/** Whether the time is still ahead (a spoiler). Unknown times are not. */
export const isUnreleased = (value: TimeValue | null | undefined, now = Date.now()): boolean => {
  const time = toTime(value);
  return time !== null && time > now;
};

// The fields `toLocaleString` shows by default.
const DATE_TIME_FIELDS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric"
};

/**
 * The date and time text in the visitor's date and time formats. Without a time zone it is the
 * runtime's, so a server render passes `timeZone: "UTC"` and the browser formats it again in the
 * visitor's zone.
 */
export const formatClassicDateTime = (
  value: TimeValue | null | undefined,
  locale?: string,
  timeZone?: string,
  preferences: DateTimeFormatPreferences = DEFAULT_DATE_TIME_FORMAT_PREFERENCES
): string => {
  const time = toTime(value);
  if (time === null) return "";
  return formatDateTime(
    time,
    locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    preferences,
    timeZone ? { ...DATE_TIME_FIELDS, timeZone, timeZoneName: "short" } : DATE_TIME_FIELDS
  );
};

export type CountdownParts = { days: number; hours: number; minutes: number; seconds: number };

/** What is left until `end`, or null once it has passed. */
export const countdownParts = (end: number, now: number): CountdownParts | null => {
  const left = Math.floor((end - now) / 1000);
  if (left <= 0) return null;
  return {
    days: Math.floor(left / 86_400),
    hours: Math.floor((left % 86_400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60
  };
};
