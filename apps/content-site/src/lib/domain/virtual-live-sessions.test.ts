import { describe, expect, it } from "vitest";
import type { VirtualLiveSchedule } from "#lib/domain/virtual-live.js";
import {
  getCachedDateTimeFormat,
  getDurationParts,
  getRelativeTimeParts,
  getVirtualLiveSessionState,
  getVisibleSessionDays,
  limitSessionDays,
  shouldCollapseEndedSessions,
  summarizeVirtualLiveSessions,
  UNDATED_SESSION_DAY_KEY
} from "./virtual-live-sessions";

const HOUR = 3_600_000;
const MINUTE = 60_000;

const schedule = (
  id: number,
  startAt: number | string | null,
  endAt: number | string | null,
  isAfterEvent: boolean | null = false
): VirtualLiveSchedule => ({
  id,
  virtualLiveId: 1,
  seq: id,
  startAt,
  endAt,
  isAfterEvent,
  noticeGroupId: null
});

// Hourly 30-minute sessions from 2026-11-09 11:00 UTC (20:00 in Tokyo).
const firstStart = Date.UTC(2026, 10, 9, 11);
const hourly = (count: number): VirtualLiveSchedule[] =>
  Array.from({ length: count }, (_, index) =>
    schedule(index + 1, firstStart + index * HOUR, firstStart + index * HOUR + 30 * MINUTE)
  );

describe("getVirtualLiveSessionState", () => {
  it("runs from the start up to, but not including, the end", () => {
    expect(getVirtualLiveSessionState(100, 200, 99)).toBe("upcoming");
    expect(getVirtualLiveSessionState(100, 200, 100)).toBe("now");
    expect(getVirtualLiveSessionState(100, 200, 199)).toBe("now");
    expect(getVirtualLiveSessionState(100, 200, 200)).toBe("ended");
  });

  it("keeps a started session without an end running", () => {
    expect(getVirtualLiveSessionState(100, null, 150)).toBe("now");
    expect(getVirtualLiveSessionState(100, null, 50)).toBe("upcoming");
  });

  it("uses the end alone when the start is missing", () => {
    expect(getVirtualLiveSessionState(null, 200, 250)).toBe("ended");
    expect(getVirtualLiveSessionState(null, null, 250)).toBe("upcoming");
  });
});

describe("summarizeVirtualLiveSessions", () => {
  it("groups sessions by the day they start on in the given time zone", () => {
    const summary = summarizeVirtualLiveSessions(hourly(6), firstStart, "Asia/Tokyo");

    expect(summary.days.map((day) => [day.key, day.sessions.length])).toEqual([
      ["2026-11-09", 4],
      ["2026-11-10", 2]
    ]);
    // The same sessions all start on one UTC day.
    expect(summarizeVirtualLiveSessions(hourly(6), firstStart, "UTC").days).toHaveLength(1);
  });

  it("finds the running and the next session and counts the ended ones", () => {
    const now = firstStart + 2 * HOUR + 10 * MINUTE;
    const summary = summarizeVirtualLiveSessions(hourly(6), now, "UTC");

    expect(summary.total).toBe(6);
    expect(summary.endedCount).toBe(2);
    expect(summary.current?.startMs).toBe(firstStart + 2 * HOUR);
    expect(summary.next?.startMs).toBe(firstStart + 3 * HOUR);
    expect(summary.allEnded).toBe(false);
    expect(summary.uniformDurationMs).toBe(30 * MINUTE);
  });

  it("has no running session between two sessions, only the next one", () => {
    const summary = summarizeVirtualLiveSessions(hourly(3), firstStart + 45 * MINUTE, "UTC");

    expect(summary.current).toBeNull();
    expect(summary.next?.startMs).toBe(firstStart + HOUR);
  });

  it("has neither for a fully ended live", () => {
    const summary = summarizeVirtualLiveSessions(hourly(3), firstStart + 10 * HOUR, "UTC");

    expect(summary.current).toBeNull();
    expect(summary.next).toBeNull();
    expect(summary.allEnded).toBe(true);
  });

  it("sorts sessions by start and lists sessions without a start last", () => {
    const summary = summarizeVirtualLiveSessions(
      [
        schedule(1, null, null),
        schedule(2, firstStart + HOUR, firstStart + 2 * HOUR),
        schedule(3, String(firstStart), String(firstStart + HOUR), true)
      ],
      0,
      "UTC"
    );

    expect(summary.days.map((day) => day.key)).toEqual(["2026-11-09", UNDATED_SESSION_DAY_KEY]);
    expect(summary.days[0]?.sessions.map((session) => session.startMs)).toEqual([
      firstStart,
      firstStart + HOUR
    ]);
    expect(summary.days[0]?.sessions[0]?.isAfterEvent).toBe(true);
    expect(summary.days[1]?.startMs).toBeNull();
    expect(summary.uniformDurationMs).toBeNull();
  });

  it("groups a session that crosses midnight under the day it starts", () => {
    const lateStart = Date.UTC(2026, 10, 9, 23, 30);
    const summary = summarizeVirtualLiveSessions(
      [schedule(1, lateStart, lateStart + HOUR)],
      0,
      "UTC"
    );

    expect(summary.days.map((day) => day.key)).toEqual(["2026-11-09"]);
  });

  it("anchors on the running session's day, else the next session's", () => {
    const tokyo = (now: number) =>
      summarizeVirtualLiveSessions(hourly(6), now, "Asia/Tokyo").anchorDayKey;

    expect(tokyo(firstStart + 4 * HOUR + MINUTE)).toBe("2026-11-10");
    expect(tokyo(firstStart + 3 * HOUR + 45 * MINUTE)).toBe("2026-11-10");
    expect(tokyo(firstStart - HOUR)).toBe("2026-11-09");
    expect(tokyo(firstStart + 10 * HOUR)).toBeNull();
  });

  it("has no shared length when sessions differ in length", () => {
    const summary = summarizeVirtualLiveSessions(
      [
        schedule(1, firstStart, firstStart + 90 * MINUTE),
        schedule(2, firstStart + 4 * HOUR, firstStart + 4 * HOUR + 30 * MINUTE)
      ],
      0,
      "UTC"
    );

    expect(summary.uniformDurationMs).toBeNull();
  });

  it("is empty without schedules", () => {
    const summary = summarizeVirtualLiveSessions([], 0, "UTC");

    expect(summary).toMatchObject({ total: 0, allEnded: false, current: null, next: null });
    expect(summary.days).toEqual([]);
  });
});

describe("shouldCollapseEndedSessions", () => {
  it("hides ended sessions of a running live once there are more than a handful", () => {
    const sessions = hourly(10);
    expect(
      shouldCollapseEndedSessions(
        summarizeVirtualLiveSessions(sessions, firstStart + 6 * HOUR + MINUTE, "UTC")
      )
    ).toBe(true);
    expect(
      shouldCollapseEndedSessions(
        summarizeVirtualLiveSessions(sessions, firstStart + 5 * HOUR + MINUTE, "UTC")
      )
    ).toBe(false);
  });

  it("shows every session of a fully ended live", () => {
    expect(
      shouldCollapseEndedSessions(
        summarizeVirtualLiveSessions(hourly(10), firstStart + 20 * HOUR, "UTC")
      )
    ).toBe(false);
  });
});

describe("getVisibleSessionDays", () => {
  it("drops ended sessions and the days they empty only while they are hidden", () => {
    const { days } = summarizeVirtualLiveSessions(hourly(6), firstStart + 4 * HOUR, "Asia/Tokyo");

    expect(getVisibleSessionDays(days, true)).toHaveLength(2);
    const visible = getVisibleSessionDays(days, false);
    expect(visible.map((day) => day.key)).toEqual(["2026-11-10"]);
    expect(visible[0]?.sessions.map((session) => session.state)).toEqual(["now", "upcoming"]);
  });
});

describe("getRelativeTimeParts", () => {
  it("uses minutes under an hour, hours under two days, then days", () => {
    expect(getRelativeTimeParts(40 * MINUTE)).toEqual({ value: 40, unit: "minute" });
    expect(getRelativeTimeParts(30_000)).toEqual({ value: 1, unit: "minute" });
    expect(getRelativeTimeParts(5 * HOUR + 10 * MINUTE)).toEqual({ value: 5, unit: "hour" });
    expect(getRelativeTimeParts(72 * HOUR)).toEqual({ value: 3, unit: "day" });
  });
});

describe("getDurationParts", () => {
  it("uses whole hours when it can, otherwise minutes", () => {
    expect(getDurationParts(2 * HOUR)).toEqual({ value: 2, unit: "hour" });
    expect(getDurationParts(90 * MINUTE)).toEqual({ value: 90, unit: "minute" });
    expect(getDurationParts(6 * MINUTE)).toEqual({ value: 6, unit: "minute" });
  });
});

describe("limitSessionDays", () => {
  // Five sessions a day over seven UTC days, 2026-11-09 to 2026-11-15.
  const DAY = 24 * HOUR;
  const daily = Array.from({ length: 35 }, (_, index) => {
    const start = firstStart + Math.floor(index / 5) * DAY + (index % 5) * HOUR;
    return schedule(index + 1, start, start + 30 * MINUTE);
  });
  const keys = (now: number, showAll = false): string[] => {
    const summary = summarizeVirtualLiveSessions(daily, now, "UTC");
    return limitSessionDays(summary.days, summary.anchorDayKey, showAll).days.map((day) => day.key);
  };

  it("starts at the running session's day mid-run", () => {
    expect(keys(firstStart + 2 * DAY + 10 * MINUTE)).toEqual([
      "2026-11-11",
      "2026-11-12",
      "2026-11-13"
    ]);
  });

  it("starts at the first day of an upcoming live", () => {
    expect(keys(firstStart - DAY)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
  });

  it("keeps three days when the next session is on the last day", () => {
    expect(keys(firstStart + 6 * DAY)).toEqual(["2026-11-13", "2026-11-14", "2026-11-15"]);
  });

  it("shows the first three days of a fully ended live, and every day on request", () => {
    expect(keys(firstStart + 30 * DAY)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
    expect(keys(firstStart + 30 * DAY, true)).toHaveLength(7);
  });

  it("does not limit three days or fewer", () => {
    const { days } = summarizeVirtualLiveSessions(hourly(6), 0, "Asia/Tokyo");
    expect(limitSessionDays(days, null, false)).toEqual({ days, limited: false });
  });

  it("counts the undated group as the last day", () => {
    const summary = summarizeVirtualLiveSessions(
      [...hourly(3), schedule(99, null, null), schedule(4, firstStart + 30 * HOUR, null)],
      firstStart + 40 * HOUR,
      "UTC"
    );
    const window = limitSessionDays(summary.days, summary.anchorDayKey, false, 2);

    expect(summary.days.at(-1)?.key).toBe(UNDATED_SESSION_DAY_KEY);
    expect(window.limited).toBe(true);
    expect(window.days.map((day) => day.key)).toEqual(["2026-11-10", UNDATED_SESSION_DAY_KEY]);
  });
});

describe("getCachedDateTimeFormat", () => {
  it("returns the same formatter for the same locale and name", () => {
    const options: Intl.DateTimeFormatOptions = { hour: "2-digit" };
    const first = getCachedDateTimeFormat("en", "hour", options);

    expect(getCachedDateTimeFormat("en", "hour", options)).toBe(first);
    expect(getCachedDateTimeFormat("ja", "hour", options)).not.toBe(first);
  });
});
