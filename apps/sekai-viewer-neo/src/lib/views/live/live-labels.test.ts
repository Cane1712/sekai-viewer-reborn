import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatClock,
  formatDay,
  liveTypeKey,
  localTimeZone,
  timeLeft,
  utcLabel
} from "./live-labels.js";

afterEach(() => vi.restoreAllMocks());

describe("liveTypeKey", () => {
  it("maps known types to their label key", () => {
    expect(liveTypeKey("normal")).toBe("live.type.normal");
    expect(liveTypeKey("cheerful_carnival")).toBe("live.type.cheerful_carnival");
  });

  it("falls back to Other", () => {
    expect(liveTypeKey("nope")).toBe("live.type.other");
    expect(liveTypeKey(null)).toBe("live.type.other");
    expect(liveTypeKey(undefined)).toBe("live.type.other");
  });
});

describe("localTimeZone", () => {
  it("is the runtime's zone", () => {
    expect(localTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it("is undefined when Intl throws", () => {
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(() => {
      throw new Error("no intl");
    });
    expect(localTimeZone()).toBeUndefined();
  });
});

describe("utcLabel", () => {
  const at = Date.UTC(2026, 0, 15, 12);

  it("labels whole-hour offsets with a sign", () => {
    expect(utcLabel(at, "Asia/Tokyo")).toBe("UTC+9");
    expect(utcLabel(at, "UTC")).toBe("UTC+0");
    expect(utcLabel(at, "America/Los_Angeles")).toBe("UTC−8");
  });

  it("adds padded minutes for partial offsets", () => {
    expect(utcLabel(at, "Asia/Kolkata")).toBe("UTC+5:30");
    expect(utcLabel(at, "Asia/Kathmandu")).toBe("UTC+5:45");
  });
});

describe("formatClock and formatDay", () => {
  const at = Date.UTC(2026, 0, 5, 13, 5);

  it("shows the time in the given zone", () => {
    expect(formatClock(at, "en-US", "UTC")).toMatch(/^1:05\sPM$/);
    expect(formatClock(at, "en-US", "Asia/Tokyo")).toMatch(/^10:05\sPM$/);
  });

  it("shows the day with its weekday in the given zone", () => {
    expect(formatDay(at, "en-US", "UTC")).toMatch(/\(Mon\)$/);
    expect(formatDay(Date.UTC(2026, 0, 5, 20), "en-US", "Asia/Tokyo")).toMatch(/\(Tue\)$/);
  });
});

describe("timeLeft", () => {
  const now = Date.UTC(2026, 0, 1);

  it("splits the time into days, hours and minutes", () => {
    const end = now + ((2 * 24 + 3) * 60 + 4) * 60_000;
    expect(timeLeft(end, now)).toEqual({ days: 2, hours: 3, minutes: 4 });
  });

  it("rounds up to the minute", () => {
    expect(timeLeft(now + 1, now)).toEqual({ days: 0, hours: 0, minutes: 1 });
    expect(timeLeft(now + 60_001, now)).toEqual({ days: 0, hours: 0, minutes: 2 });
  });

  it("is zero once over", () => {
    expect(timeLeft(now - 5 * 60_000, now)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
});
