import { describe, expect, it } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES as AUTO } from "@platform/ui-shell/date-time-format";
import {
  formatGachaPeriod,
  getGachaStatus,
  getGachaTiming,
  isPermanentGacha
} from "./gacha-schedule";

const start = Date.UTC(2026, 10, 30, 3);
const end = Date.UTC(2026, 11, 10, 2, 59);
const permanentEnd = Date.UTC(2099, 0, 1);

describe("getGachaStatus", () => {
  it("is upcoming before the start", () => {
    expect(getGachaStatus(start, end, start - 1)).toBe("upcoming");
  });

  it("is upcoming before the start even without an end", () => {
    expect(getGachaStatus(start, null, start - 1)).toBe("upcoming");
  });

  it("is current from the start until just before the end", () => {
    expect(getGachaStatus(start, end, start)).toBe("current");
    expect(getGachaStatus(start, end, end - 1)).toBe("current");
  });

  it("is ended from exactly the end on", () => {
    expect(getGachaStatus(start, end, end)).toBe("ended");
    expect(getGachaStatus(start, end, end + 1)).toBe("ended");
  });

  it("treats a missing start as started", () => {
    expect(getGachaStatus(null, end, start)).toBe("current");
    expect(getGachaStatus("not a date", end, end)).toBe("ended");
  });

  it("is unknown without an end once started", () => {
    expect(getGachaStatus(start, null, end)).toBeNull();
    expect(getGachaStatus(null, null, end)).toBeNull();
  });
});

describe("getGachaTiming", () => {
  it("counts down to the start of an upcoming gacha", () => {
    expect(getGachaTiming(start, end, start - 5000)).toEqual({
      status: "upcoming",
      remainingMs: 5000,
      showCountdown: true
    });
  });

  it("counts down to the end of a running gacha, even without a start", () => {
    expect(getGachaTiming(null, end, end - 5000)).toEqual({
      status: "current",
      remainingMs: 5000,
      showCountdown: true
    });
  });

  it("stops the countdown together with the chip at exactly the end", () => {
    expect(getGachaTiming(start, end, end)).toEqual({
      status: "ended",
      remainingMs: 0,
      showCountdown: false
    });
  });

  it("has no countdown for a running permanent gacha but one before it starts", () => {
    expect(getGachaTiming(start, permanentEnd, start).showCountdown).toBe(false);
    expect(getGachaTiming(start, permanentEnd, start - 1).showCountdown).toBe(true);
  });

  it("has no countdown without an end", () => {
    expect(getGachaTiming(start, null, end)).toEqual({
      status: null,
      remainingMs: 0,
      showCountdown: false
    });
  });
});

describe("isPermanentGacha", () => {
  it("treats an end in 2090 or later as permanent", () => {
    expect(isPermanentGacha(permanentEnd)).toBe(true);
    expect(isPermanentGacha(end)).toBe(false);
    expect(isPermanentGacha(null)).toBe(false);
  });
});

describe("formatGachaPeriod", () => {
  it("joins the start and end date-times", () => {
    const period = formatGachaPeriod(start, end, "en", AUTO, "Permanent");
    expect(period).toContain(" – ");
    expect(period).not.toContain("Permanent");
    expect(period.split(" – ")).toHaveLength(2);
  });

  it("shows the permanent label instead of a placeholder end", () => {
    const period = formatGachaPeriod(start, permanentEnd, "en", AUTO, "Permanent");
    expect(period.endsWith(" – Permanent")).toBe(true);
    expect(period).not.toContain("2099");
  });

  it("keeps the placeholder for a missing start", () => {
    expect(formatGachaPeriod(null, end, "en", AUTO, "Permanent").startsWith("-- – ")).toBe(true);
  });
});
