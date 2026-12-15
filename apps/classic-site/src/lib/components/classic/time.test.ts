import { describe, expect, it } from "vitest";
import { formatClassicDateTime } from "./time.js";

const AT = Date.UTC(2024, 0, 2, 13, 0, 0);

describe("formatClassicDateTime", () => {
  it("formats as the locale does by default", () => {
    expect(formatClassicDateTime(AT, "en-US", "UTC")).toBe(
      new Date(AT).toLocaleString("en-US", { timeZone: "UTC", timeZoneName: "short" })
    );
  });

  it("follows the chosen date and time formats", () => {
    const text = formatClassicDateTime(AT, "en-US", "UTC", { timeFormat: "24", dateFormat: "ymd" });
    expect(text).toContain("2024-01-02");
    expect(text).toContain("13:00:00");
    expect(text).not.toContain("PM");
  });
});
