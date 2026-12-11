import { formatDateTime, type DateTimeFormatPreferences } from "./date-time-format";

/**
 * Short list-card dates shared by the sites. Inputs are millisecond timestamps;
 * each site normalizes its own raw values first.
 */

/**
 * Month and day, such as `12/06` in `en`, plus the year outside the current one; the date format
 * preference sets the order.
 */
export const formatShortDate = (
  timestampMs: number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  nowMs: number = Date.now()
): string | null => {
  if (timestampMs === null || !Number.isFinite(timestampMs)) {
    return null;
  }

  // Month/day alone is ambiguous once the date falls in another year.
  const showYear = new Date(timestampMs).getFullYear() !== new Date(nowMs).getFullYear();
  return formatDateTime(timestampMs, locale, preferences, {
    ...(showYear ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit"
  });
};

/** Game data gives items without an end an end date in 2099; any end from this year on means none. */
const PERMANENT_END_YEAR = 2090;

export const isPermanentEnd = (timestampMs: number | null): boolean =>
  timestampMs !== null &&
  Number.isFinite(timestampMs) &&
  new Date(timestampMs).getUTCFullYear() >= PERMANENT_END_YEAR;

/**
 * `start – end` in month/day form (with years outside the current one), or `start – Permanent`
 * when the end is a placeholder far-future date; null unless both ends are dates.
 */
export const formatShortDateRange = (
  startMs: number | null,
  endMs: number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  permanentLabel: string,
  nowMs: number = Date.now()
): string | null => {
  const start = formatShortDate(startMs, locale, preferences, nowMs);
  const end = isPermanentEnd(endMs)
    ? permanentLabel
    : formatShortDate(endMs, locale, preferences, nowMs);
  return start && end ? `${start} – ${end}` : null;
};
