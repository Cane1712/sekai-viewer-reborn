import { describe, expect, it } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES as AUTO } from "./date-time-format";
import { formatShortDate, formatShortDateRange, isPermanentEnd } from "./short-date";

const now = Date.UTC(2026, 11, 6, 12);
const start = Date.UTC(2026, 11, 6, 12);
const end = Date.UTC(2026, 11, 13, 12);

describe("short-date", () => {
  it("formats month and day, adding the year outside the current one", () => {
    expect(formatShortDate(start, "en-US", AUTO, now)).toBe("12/06");
    expect(formatShortDate(Date.UTC(2025, 5, 15, 12), "en-US", AUTO, now)).toBe("06/15/2025");
    expect(formatShortDate(null, "en-US", AUTO, now)).toBeNull();
    expect(formatShortDate(Number.NaN, "en-US", AUTO, now)).toBeNull();
  });

  it("formats a range, or null unless both ends are dates", () => {
    expect(formatShortDateRange(start, end, "en-US", AUTO, "Permanent", now)).toBe("12/06 – 12/13");
    expect(formatShortDateRange(start, null, "en-US", AUTO, "Permanent", now)).toBeNull();
    expect(formatShortDateRange(null, end, "en-US", AUTO, "Permanent", now)).toBeNull();
  });

  it("uses the permanent label for a far-future placeholder end", () => {
    const placeholder = Date.UTC(2099, 11, 31, 12);
    expect(isPermanentEnd(placeholder)).toBe(true);
    expect(isPermanentEnd(end)).toBe(false);
    expect(formatShortDateRange(start, placeholder, "en-US", AUTO, "Permanent", now)).toBe(
      "12/06 – Permanent"
    );
    expect(formatShortDateRange(start, placeholder, "en-US", AUTO, "", now)).toBeNull();
  });

  it("orders month and day by the date format preference", () => {
    const ymd = { timeFormat: "auto", dateFormat: "ymd" } as const;
    const dmy = { timeFormat: "auto", dateFormat: "dmy" } as const;
    expect(formatShortDate(start, "en-US", ymd, now)).toBe("12-06");
    expect(formatShortDate(start, "en-US", dmy, now)).toBe("06/12");
    expect(formatShortDate(Date.UTC(2025, 5, 15, 12), "en-US", ymd, now)).toBe("2025-06-15");
    expect(formatShortDateRange(start, end, "en-US", dmy, "Permanent", now)).toBe("06/12 – 13/12");
  });
});
