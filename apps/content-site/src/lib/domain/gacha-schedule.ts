import { isPermanentEnd } from "#lib/domain/home-latest.js";
import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
import type { DateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";

export type GachaStatus = "current" | "upcoming" | "ended";

export type GachaTiming = Readonly<{
  status: GachaStatus | null;
  /** Time left until the start (upcoming) or the end (current); 0 otherwise. */
  remainingMs: number;
  /** Whether a countdown means something: upcoming, or current with a real end. */
  showCountdown: boolean;
}>;

/**
 * The one schedule rule for chips and countdowns: `upcoming` before the start, `current`
 * until the end (exclusive; a missing start counts as started), `ended` from the end on,
 * and null when the end is not a date.
 */
export const getGachaTiming = (
  startAt: string | number | null,
  endAt: string | number | null,
  nowMs: number = Date.now()
): GachaTiming => {
  const startMs = toTimestampMs(startAt);
  if (startMs !== null && nowMs < startMs) {
    return { status: "upcoming", remainingMs: startMs - nowMs, showCountdown: true };
  }

  const endMs = toTimestampMs(endAt);
  if (endMs === null) {
    return { status: null, remainingMs: 0, showCountdown: false };
  }

  if (nowMs < endMs) {
    // A countdown to the far-future placeholder end of a permanent gacha means nothing.
    return { status: "current", remainingMs: endMs - nowMs, showCountdown: !isPermanentEnd(endAt) };
  }

  return { status: "ended", remainingMs: 0, showCountdown: false };
};

export const getGachaStatus = (
  startAt: string | number | null,
  endAt: string | number | null,
  nowMs: number = Date.now()
): GachaStatus | null => getGachaTiming(startAt, endAt, nowMs).status;

/** Whether the gacha has the game's far-future placeholder end instead of a real one. */
export const isPermanentGacha = (endAt: string | number | null): boolean => isPermanentEnd(endAt);

/** `start – end` as full date-times, or `start – Permanent` for a gacha without an end. */
export const formatGachaPeriod = (
  startAt: string | number | null,
  endAt: string | number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  permanentLabel: string
): string => {
  const end = isPermanentEnd(endAt)
    ? permanentLabel
    : formatDisplayDateTime(endAt, locale, preferences);
  return `${formatDisplayDateTime(startAt, locale, preferences)} – ${end}`;
};
