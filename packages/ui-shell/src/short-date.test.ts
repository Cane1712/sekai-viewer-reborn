import { describe, expect, it } from "vitest";
import { formatShortDate, formatShortDateRange, isPermanentEnd } from "./short-date";

const now = Date.UTC(2026, 11, 6, 12);
const start = Date.UTC(2026, 11, 6, 12);
const end = Date.UTC(2026, 11, 13, 12);

describe("short-date", () => {
  it("formats month and day, adding the year outside the current one", () => {
    expect(formatShortDate(start, "en-US", now)).toBe("12/06");
    expect(formatShortDate(Date.UTC(2025, 5, 15, 12), "en-US", now)).toBe("06/15/2025");
    expect(formatShortDate(null, "en-US", now)).toBeNull();
    expect(formatShortDate(Number.NaN, "en-US", now)).toBeNull();
  });

  it("formats a range, or null unless both ends are dates", () => {
    expect(formatShortDateRange(start, end, "en-US", "Permanent", now)).toBe("12/06 – 12/13");
    expect(formatShortDateRange(start, null, "en-US", "Permanent", now)).toBeNull();
    expect(formatShortDateRange(null, end, "en-US", "Permanent", now)).toBeNull();
  });

  it("uses the permanent label for a far-future placeholder end", () => {
    const placeholder = Date.UTC(2099, 11, 31, 12);
    expect(isPermanentEnd(placeholder)).toBe(true);
    expect(isPermanentEnd(end)).toBe(false);
    expect(formatShortDateRange(start, placeholder, "en-US", "Permanent", now)).toBe(
      "12/06 – Permanent"
    );
    expect(formatShortDateRange(start, placeholder, "en-US", "", now)).toBeNull();
  });
});
