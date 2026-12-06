import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDetail } from "#lib/domain/event-detail.js";
import EventDetailHero from "./EventDetailHero.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const labels = {
  status: { ongoing: "Current Event", upcoming: "Upcoming", ended: "Event Ended" },
  endsIn: "Ends In",
  startsIn: "Starts In",
  timeUnits: { day: "Day", hour: "Hour", minute: "Minute", second: "Second" }
};

const renderHero = (
  startAt: number | null,
  endAt: number | null,
  assetBundleName: string | null = "event_pulse_2026"
) =>
  render(EventDetailHero, {
    event: {
      id: "228",
      title: "Spark the Pulse",
      startAt,
      endAt,
      assetBundleName
    } as unknown as EventDetail,
    region: "jp",
    uiLocale: "en",
    labels
  });

describe("EventDetailHero", () => {
  it("names the event in the page heading with its status, period, and banner", () => {
    const { container, getByRole, getByTestId } = renderHero(now - day, now + 3 * day);

    expect(getByRole("heading", { level: 1, name: "Spark the Pulse" })).toBeTruthy();
    expect(getByTestId("event-detail-status").textContent).toBe("Current Event");
    expect(getByTestId("event-detail-hero").textContent).toContain(" – ");
    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/home/banner/event_pulse_2026/event_pulse_2026.webp"
    );
  });

  it("counts down to the end while the event runs and keeps ticking", async () => {
    const { getByTestId } = renderHero(now - day, now + 3 * day + 2 * 3_600_000);

    const countdown = getByTestId("event-detail-countdown");
    expect(countdown.textContent).toContain("Ends In");
    expect(countdown.textContent).toMatch(/3\s*Day/);
    expect(countdown.textContent).toMatch(/02\s*Hour/);

    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(getByTestId("event-detail-countdown").textContent).toMatch(/01\s*Hour/);
  });

  it("ends the chip and the countdown together at exactly the end and stops the timer", async () => {
    const { getByTestId, queryByTestId } = renderHero(now - day, now + 2000);

    expect(getByTestId("event-detail-countdown")).toBeTruthy();

    await vi.advanceTimersByTimeAsync(2000);
    expect(getByTestId("event-detail-status").textContent).toBe("Event Ended");
    expect(queryByTestId("event-detail-countdown")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("counts down to the start of an upcoming event", () => {
    const { getByTestId } = renderHero(now + day, now + 2 * day);

    expect(getByTestId("event-detail-status").textContent).toBe("Upcoming");
    expect(getByTestId("event-detail-countdown").textContent).toContain("Starts In");
  });

  it("has no countdown or timer after the end", () => {
    const { getByTestId, queryByTestId } = renderHero(now - 3 * day, now - day);

    expect(getByTestId("event-detail-status").textContent).toBe("Event Ended");
    expect(queryByTestId("event-detail-countdown")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows no chip and no banner when the event has neither an end date nor artwork", () => {
    const { container, queryByTestId } = renderHero(null, null, null);

    expect(queryByTestId("event-detail-status")).toBeNull();
    expect(queryByTestId("event-detail-countdown")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
