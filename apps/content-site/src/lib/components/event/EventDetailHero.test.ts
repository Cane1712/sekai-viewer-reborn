import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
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
  assetBundleName: string | null = "event_pulse_2026",
  gallery: { label: string; onclick: () => void } | null = null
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
    labels,
    gallery
  });

const image = (container: HTMLElement, path: string): HTMLImageElement | null =>
  container.querySelector(`img[src*="${path}"]`);

/** Fails the image's first try and both delayed retries. */
const failImage = async (container: HTMLElement, path: string): Promise<void> => {
  for (const delay of [0, 400, 1100]) {
    await vi.advanceTimersByTimeAsync(delay);
    await fireEvent.error(image(container, path)!);
  }
  await tick();
};

describe("EventDetailHero", () => {
  it("names the event over its background art with the logo, status, and period", () => {
    const { container, getByRole, getByTestId } = renderHero(now - day, now + 3 * day);

    const heading = getByRole("heading", { level: 1, name: "Spark the Pulse" });
    const hero = getByTestId("event-detail-hero");
    expect(hero.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(hero.className).toContain("rounded-3xl");
    expect(getByTestId("event-detail-status").textContent).toBe("Current Event");
    expect(hero.textContent).toContain(" – ");

    const backdrop = getByTestId("detail-hero-backdrop");
    expect(backdrop.getAttribute("aria-hidden")).toBe("true");
    expect(backdrop.querySelector("img")?.getAttribute("src")).toContain(
      "/event/event_pulse_2026/screen/bg.webp"
    );
    // The backdrop shows the placeholder until it has loaded.
    expect(backdrop.querySelector(".skeleton")).not.toBeNull();
    expect(getByTestId("detail-hero-logo").getAttribute("src")).toContain(
      "/event/event_pulse_2026/logo/logo.webp"
    );
    expect(image(container, "/home/banner/")).toBeNull();
  });

  it("fades the backdrop in once it has loaded", async () => {
    const { getByTestId } = renderHero(now - day, now + 3 * day);
    const backdrop = getByTestId("detail-hero-backdrop");

    await fireEvent.load(backdrop.querySelector("img")!);
    expect(backdrop.querySelector(".skeleton")).toBeNull();
    expect(backdrop.querySelector("img")?.classList).toContain("opacity-100");
  });

  it("falls back to the banner beside the text when the background cannot load", async () => {
    const { container, getByRole, queryByTestId } = renderHero(now - day, now + 3 * day);

    await failImage(container, "/screen/bg.webp");

    expect(queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(queryByTestId("detail-hero-logo")).toBeNull();
    expect(image(container, "/home/banner/event_pulse_2026/event_pulse_2026.webp")).not.toBeNull();
    expect(getByRole("heading", { level: 1, name: "Spark the Pulse" })).toBeTruthy();
  });

  it("keeps the background and leaves out a logo that cannot load", async () => {
    const { container, getByTestId, queryByTestId } = renderHero(now - day, now + 3 * day);

    await failImage(container, "/logo/logo.webp");

    expect(queryByTestId("detail-hero-logo")).toBeNull();
    expect(getByTestId("detail-hero-backdrop").querySelector("img")?.getAttribute("src")).toContain(
      "/screen/bg.webp"
    );
    expect(image(container, "/home/banner/")).toBeNull();
  });

  it("opens the gallery from the corner button", async () => {
    const onclick = vi.fn();
    const { getByRole } = renderHero(now - day, now + 3 * day, "event_pulse_2026", {
      label: "Gallery",
      onclick
    });

    await fireEvent.click(getByRole("button", { name: "Gallery" }));
    expect(onclick).toHaveBeenCalledTimes(1);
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

  it("shows no chip and no art when the event has neither an end date nor artwork", () => {
    const { container, queryByTestId } = renderHero(null, null, null);

    expect(queryByTestId("event-detail-status")).toBeNull();
    expect(queryByTestId("event-detail-countdown")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
