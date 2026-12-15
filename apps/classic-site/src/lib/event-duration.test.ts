import { describe, expect, it } from "vitest";
import { humanizeRemaining } from "./event-duration";

const minute = 60_000;

describe("remaining time", () => {
  it("names days, hours and minutes and leaves zero units out", () => {
    expect(humanizeRemaining((3 * 1440 + 4 * 60 + 12) * minute)).toBe(
      "3 days, 4 hours, 12 minutes"
    );
    expect(humanizeRemaining((1440 + 1) * minute)).toBe("1 day, 1 minute");
  });

  it("rounds to the nearest minute", () => {
    expect(humanizeRemaining(90 * 1000)).toBe("2 minutes");
    expect(humanizeRemaining(29 * 1000)).toBe("0 minutes");
  });

  it("answers zero minutes for a time that has passed", () => {
    expect(humanizeRemaining(-5 * minute)).toBe("0 minutes");
  });

  it("uses the visitor's locale for the unit words", () => {
    expect(humanizeRemaining(60 * minute, "de")).toBe("1 Stunde");
  });

  it("falls back to English words when the locale is not valid", () => {
    expect(humanizeRemaining(61 * minute, "!!")).toBe("1 hour, 1 minute");
    expect(humanizeRemaining(0, "!!")).toBe("0 minutes");
  });
});
