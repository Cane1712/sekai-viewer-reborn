import { describe, expect, it, vi } from "vitest";
import {
  getCountdownParts,
  getCurrentEventStageArt,
  getCurrentEventStageMode,
  getCurrentEventTiming
} from "./current-event-stage";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const start = Date.UTC(2026, 0, 1);
const end = Date.UTC(2026, 0, 11);

describe("getCurrentEventTiming", () => {
  it("counts down to the start before the event begins", () => {
    expect(getCurrentEventTiming(start, end, start - 5000)).toEqual({
      phase: "upcoming",
      remainingMs: 5000,
      elapsedPercent: 0
    });
  });

  it("counts down to the end and reports the elapsed share while ongoing", () => {
    expect(getCurrentEventTiming(start, end, start + (end - start) * 0.546)).toEqual({
      phase: "ongoing",
      remainingMs: (end - start) * 0.454,
      elapsedPercent: 54
    });
  });

  it("accepts second-based and ISO timestamps", () => {
    expect(
      getCurrentEventTiming(String(start / 1000), new Date(end).toISOString(), start).phase
    ).toBe("ongoing");
  });

  it("leaves the elapsed share unknown without a usable start", () => {
    expect(getCurrentEventTiming(null, end, start).elapsedPercent).toBeNull();
  });

  it("keeps a zero-length schedule upcoming until it starts", () => {
    expect(getCurrentEventTiming(end, end, end - 1).phase).toBe("upcoming");
  });

  it("reports an ended event as complete", () => {
    expect(getCurrentEventTiming(start, end, end)).toEqual({
      phase: "ended",
      remainingMs: 0,
      elapsedPercent: 100
    });
    expect(getCurrentEventTiming(null, null, end)).toEqual({
      phase: "ended",
      remainingMs: 0,
      elapsedPercent: null
    });
  });
});

describe("getCountdownParts", () => {
  it("shows days, hours, and minutes for a day or more", () => {
    const ms = ((3 * 24 + 20) * 3600 + 17 * 60 + 42) * 1000;
    expect(getCountdownParts(ms)).toEqual([
      { unit: "day", value: 3 },
      { unit: "hour", value: 20 },
      { unit: "minute", value: 17 }
    ]);
  });

  it("switches to hours, minutes, and seconds under a day", () => {
    expect(getCountdownParts((5 * 3600 + 4 * 60 + 3) * 1000 + 999)).toEqual([
      { unit: "hour", value: 5 },
      { unit: "minute", value: 4 },
      { unit: "second", value: 3 }
    ]);
  });

  it("never shows negative values", () => {
    expect(getCountdownParts(-1000).map((part) => part.value)).toEqual([0, 0, 0]);
  });
});

describe("getCurrentEventStageArt", () => {
  it("builds the backdrop, logo, and banner URLs for the region", () => {
    expect(getCurrentEventStageArt(" event_pulse_2026 ", "en")).toEqual({
      background:
        "https://assets.example.test/sekai-en-assets/event/event_pulse_2026/screen/bg.webp",
      logo: "https://assets.example.test/sekai-en-assets/event/event_pulse_2026/logo/logo.webp",
      banner:
        "https://assets.example.test/sekai-en-assets/home/banner/event_pulse_2026/event_pulse_2026.webp"
    });
  });

  it("has no art without an asset bundle", () => {
    expect(getCurrentEventStageArt(null, "jp")).toBeNull();
    expect(getCurrentEventStageArt("  ", "jp")).toBeNull();
  });
});

describe("getCurrentEventStageMode", () => {
  const art = getCurrentEventStageArt("event_pulse_2026", "jp");

  it("draws the backdrop and logo until one of them fails", () => {
    expect(getCurrentEventStageMode(art, false)).toBe("art");
    expect(getCurrentEventStageMode(art, true)).toBe("banner");
  });

  it("falls back to a plain card without art", () => {
    expect(getCurrentEventStageMode(null, false)).toBe("plain");
  });
});
