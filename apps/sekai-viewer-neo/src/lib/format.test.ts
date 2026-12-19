import { afterEach, describe, expect, it } from "vitest";
import { displayFormat, displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatMonthDay,
  formatPercent,
  formatTime,
  remaining
} from "./format.js";

describe("format", () => {
  it("splits the time left into days and a clock", () => {
    const now = 0;
    expect(remaining(((2 * 24 + 9) * 60 + 41) * 60_000 + 30_000, now)).toEqual({
      days: 2,
      clock: "09:41",
      past: false
    });
    expect(remaining(0, 10).past).toBe(true);
  });

  it("formats durations and rates", () => {
    expect(formatDuration(121)).toBe("2:01");
    expect(formatDuration(null)).toBe("—");
    expect(formatPercent(0.004, "en")).toBe("0.4%");
    expect(formatPercent(0.000033, "en")).toBe("0.0033%");
    expect(formatPercent(0.885, "en")).toBe("88.5%");
  });

  describe("dates and times as settings › Time chooses", () => {
    // 2026-12-04 15:05 in Tokyo.
    const at = Date.UTC(2026, 11, 4, 6, 5);
    afterEach(() => {
      displayFormat.date = "auto";
      displayFormat.clock = "auto";
      displayTimeZone.current = undefined;
    });

    it("follows the interface language on Auto", () => {
      displayTimeZone.current = "Asia/Tokyo";
      expect(formatDate(at, "ja")).toBe("2026/12/04");
      expect(formatTime(at, "en")).toBe("3:05 PM");
    });

    it("uses the chosen date order", () => {
      displayTimeZone.current = "Asia/Tokyo";
      const orders = {
        ymd: "2026/12/04",
        mdy: "12/04/2026",
        dmy: "04/12/2026",
        "dmy-dot": "04.12.2026",
        "ymd-dot": "2026.12.04",
        "ymd-cjk": "2026年12月4日",
        iso: "2026-12-04"
      };
      for (const [order, date] of Object.entries(orders)) {
        displayFormat.date = order as keyof typeof orders;
        expect(formatDate(at, "en")).toBe(date);
      }
      displayFormat.date = "dmy";
      expect(formatMonthDay(at, "en")).toBe("4/12");
      expect(formatDateTime(at, "en")).toBe("04/12/2026 3:05 PM");
      const monthDays = { "dmy-dot": "4.12.", "ymd-dot": "12.4", "ymd-cjk": "12月4日" } as const;
      for (const [order, monthDay] of Object.entries(monthDays)) {
        displayFormat.date = order as keyof typeof monthDays;
        expect(formatMonthDay(at, "en")).toBe(monthDay);
      }
    });

    it("uses the chosen clock", () => {
      displayTimeZone.current = "Asia/Tokyo";
      displayFormat.clock = "24h";
      expect(formatTime(at, "en")).toBe("15:05");
      displayFormat.clock = "12h";
      expect(formatTime(at, "ja")).toBe("午後3:05");
    });

    it("can format in another zone", () => {
      displayFormat.date = "ymd";
      expect(formatMonthDay(Date.UTC(2000, 0, 8), "en", "UTC")).toBe("1/8");
    });
  });
});
