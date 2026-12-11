import { describe, expect, it } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES as AUTO } from "@platform/ui-shell/date-time-format";
import { formatDisplayDateTime } from "./date-time";

// Local time, so the expectations do not depend on the runner's zone.
const value = new Date(2026, 11, 10, 15, 4).getTime();

describe("formatDisplayDateTime", () => {
  it("keeps the interface language's format with auto preferences", () => {
    expect(formatDisplayDateTime(value, "en", AUTO)).toBe(
      new Intl.DateTimeFormat("en", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      }).format(value)
    );
  });

  it("applies the date and time format preferences", () => {
    expect(formatDisplayDateTime(value, "en", { timeFormat: "24", dateFormat: "ymd" })).toBe(
      "2026-12-10 15:04"
    );
    expect(formatDisplayDateTime(value, "ja", { timeFormat: "24", dateFormat: "dmy" })).toBe(
      "10/12/2026 15:04"
    );
  });

  it("returns a placeholder or the raw value when there is no valid date", () => {
    expect(formatDisplayDateTime(null, "en", AUTO)).toBe("--");
    expect(formatDisplayDateTime("not a date", "en", AUTO)).toBe("not a date");
  });
});
