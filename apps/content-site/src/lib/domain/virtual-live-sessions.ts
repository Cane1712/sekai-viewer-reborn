import type { VirtualLiveSchedule } from "#lib/domain/virtual-live.js";
import { toTimestampMs } from "#lib/time/date-time.js";

export type VirtualLiveSessionState = "ended" | "now" | "upcoming";

export type VirtualLiveSession = Readonly<{
  key: string;
  startMs: number | null;
  endMs: number | null;
  state: VirtualLiveSessionState;
  isAfterEvent: boolean;
}>;

/** The sessions that start on one calendar day; `startMs` is null for sessions without a start. */
export type VirtualLiveSessionDay = Readonly<{
  key: string;
  startMs: number | null;
  sessions: VirtualLiveSession[];
}>;

export type VirtualLiveSessionSummary = Readonly<{
  total: number;
  /** The length every session shares, or null when they differ or one has no time. */
  uniformDurationMs: number | null;
  current: VirtualLiveSession | null;
  next: VirtualLiveSession | null;
  endedCount: number;
  allEnded: boolean;
  days: VirtualLiveSessionDay[];
  /** The day of the running session, or else of the next one; null when neither exists. */
  anchorDayKey: string | null;
}>;

export type SessionDayWindow = Readonly<{
  days: VirtualLiveSessionDay[];
  /** Whether there are more days than the limit, so a toggle can show them all. */
  limited: boolean;
}>;

export type RelativeTimeParts = Readonly<{
  value: number;
  unit: "minute" | "hour" | "day";
}>;

/** Sessions without a start date are listed last under this day key. */
export const UNDATED_SESSION_DAY_KEY = "undated";

/** A running or upcoming live hides its ended sessions once there are more than this many. */
export const ENDED_SESSIONS_COLLAPSE_THRESHOLD = 5;

/** At most this many day rows show until the reader asks for every day. */
export const SESSION_DAY_LIMIT = 3;

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

export const getVirtualLiveSessionState = (
  startMs: number | null,
  endMs: number | null,
  nowMs: number
): VirtualLiveSessionState => {
  if (startMs !== null && startMs <= nowMs) {
    // A started session without an end time cannot be shown to have ended, so it runs.
    return endMs === null || nowMs < endMs ? "now" : "ended";
  }
  return endMs !== null && endMs <= nowMs ? "ended" : "upcoming";
};

const compareSessions = (left: VirtualLiveSession, right: VirtualLiveSession): number => {
  if (left.startMs === null || right.startMs === null) {
    return (left.startMs === null ? 1 : 0) - (right.startMs === null ? 1 : 0);
  }
  return left.startMs - right.startMs;
};

const getUniformDuration = (sessions: VirtualLiveSession[]): number | null => {
  const durations = new Set(
    sessions.map(({ startMs, endMs }) =>
      startMs === null || endMs === null ? null : endMs - startMs
    )
  );
  const [duration] = durations;
  return durations.size === 1 && duration !== null && duration !== undefined && duration > 0
    ? duration
    : null;
};

const namedFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * A date formatter cached by locale and a caller-chosen name for its options, so the
 * sessions panel's clock ticks never rebuild one.
 */
export const getCachedDateTimeFormat = (
  locale: string,
  name: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat => {
  const cacheKey = `${locale}|${name}`;
  const cached = namedFormatters.get(cacheKey);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(locale, options);
  namedFormatters.set(cacheKey, formatter);
  return formatter;
};

const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>();
const getDayKeyFormatter = (timeZone: string | undefined): Intl.DateTimeFormat => {
  const cacheKey = timeZone ?? "";
  const cached = dayKeyFormatters.get(cacheKey);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  dayKeyFormatters.set(cacheKey, formatter);
  return formatter;
};

/**
 * Groups the sessions by the calendar day they start on, in `timeZone` (the runtime's own
 * zone when omitted, as the page's dates are), and finds the running and the next session.
 */
export const summarizeVirtualLiveSessions = (
  schedules: readonly VirtualLiveSchedule[],
  nowMs: number,
  timeZone?: string
): VirtualLiveSessionSummary => {
  const dayKeyFormatter = getDayKeyFormatter(timeZone);
  const sessions = schedules
    .map((schedule, index): VirtualLiveSession => {
      const startMs = toTimestampMs(schedule.startAt);
      const endMs = toTimestampMs(schedule.endAt);
      return {
        key: `${schedule.id ?? "session"}-${index}`,
        startMs,
        endMs,
        state: getVirtualLiveSessionState(startMs, endMs, nowMs),
        isAfterEvent: schedule.isAfterEvent === true
      };
    })
    .toSorted(compareSessions);

  const days = new Map<
    string,
    { key: string; startMs: number | null; sessions: VirtualLiveSession[] }
  >();
  const dayKeyBySession = new Map<VirtualLiveSession, string>();
  for (const session of sessions) {
    const key =
      session.startMs === null ? UNDATED_SESSION_DAY_KEY : dayKeyFormatter.format(session.startMs);
    const day = days.get(key) ?? { key, startMs: session.startMs, sessions: [] };
    day.sessions.push(session);
    days.set(key, day);
    dayKeyBySession.set(session, key);
  }

  const endedCount = sessions.filter((session) => session.state === "ended").length;
  const current = sessions.find((session) => session.state === "now") ?? null;
  const next =
    sessions.find((session) => session.state === "upcoming" && session.startMs !== null) ?? null;
  const anchor = current ?? next;
  return {
    total: sessions.length,
    uniformDurationMs: getUniformDuration(sessions),
    current,
    next,
    endedCount,
    allEnded: sessions.length > 0 && endedCount === sessions.length,
    days: [...days.values()],
    anchorDayKey: anchor ? (dayKeyBySession.get(anchor) ?? null) : null
  };
};

/** Ended sessions start hidden only while the live still has sessions to come. */
export const shouldCollapseEndedSessions = (summary: VirtualLiveSessionSummary): boolean =>
  !summary.allEnded && summary.endedCount > ENDED_SESSIONS_COLLAPSE_THRESHOLD;

/** The days to draw, without ended sessions when they are hidden, and without emptied days. */
export const getVisibleSessionDays = (
  days: readonly VirtualLiveSessionDay[],
  showEnded: boolean
): VirtualLiveSessionDay[] =>
  showEnded
    ? [...days]
    : days
        .map((day) => ({
          ...day,
          sessions: day.sessions.filter((session) => session.state !== "ended")
        }))
        .filter((day) => day.sessions.length > 0);

/**
 * The day rows to draw: every day when `showAll` is set or there are few, otherwise
 * `limit` days from the anchor day (the running or next session's) on, or the first ones
 * when the anchor is missing, as for a fully ended live. Near the end the window keeps
 * `limit` days by starting earlier.
 */
export const limitSessionDays = (
  days: readonly VirtualLiveSessionDay[],
  anchorDayKey: string | null,
  showAll: boolean,
  limit = SESSION_DAY_LIMIT
): SessionDayWindow => {
  const limited = days.length > limit;
  if (!limited || showAll) return { days: [...days], limited };
  const anchorIndex = Math.max(
    0,
    days.findIndex((day) => day.key === anchorDayKey)
  );
  const start = Math.min(anchorIndex, days.length - limit);
  return { days: days.slice(start, start + limit), limited };
};

/** The value and unit for "in 40 minutes": minutes under an hour, hours under two days. */
export const getRelativeTimeParts = (diffMs: number): RelativeTimeParts => {
  const minutes = Math.max(0, Math.ceil(diffMs / MINUTE_MS));
  if (minutes < 60) return { value: minutes, unit: "minute" };
  const hours = Math.round(diffMs / HOUR_MS);
  if (hours < 48) return { value: hours, unit: "hour" };
  return { value: Math.round(hours / 24), unit: "day" };
};

/** A session length in whole hours when it is one, otherwise in minutes. */
export const getDurationParts = (
  durationMs: number
): Readonly<{ value: number; unit: "minute" | "hour" }> =>
  durationMs % HOUR_MS === 0
    ? { value: durationMs / HOUR_MS, unit: "hour" }
    : { value: Math.round(durationMs / MINUTE_MS), unit: "minute" };
