import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GachaDetail } from "#lib/domain/gacha-detail.js";
import GachaDetailHero from "./GachaDetailHero.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const labels = {
  fallbackTitle: "Gacha 900",
  status: { current: "Current Gacha", upcoming: "Upcoming", ended: "Ended" },
  permanent: "Permanent",
  endsIn: "Ends In",
  startsIn: "Starts In",
  timeUnits: { day: "Day", hour: "Hour", minute: "Minute", second: "Second" }
};

const renderHero = (startAt: number, endAt: number, name: string | null = "Spark the Pulse") =>
  render(GachaDetailHero, {
    gacha: { name, startAt, endAt, assetBundleName: "ab_spark" } as unknown as GachaDetail,
    gachaId: "900",
    region: "jp",
    uiLocale: "en",
    labels
  });

describe("GachaDetailHero", () => {
  it("names the gacha in the page heading with its status and period, without the region", () => {
    const { getByRole, getByTestId } = renderHero(now - day, now + 3 * day);

    expect(getByRole("heading", { level: 1, name: "Spark the Pulse" })).toBeTruthy();
    expect(getByTestId("gacha-detail-status").textContent).toBe("Current Gacha");
    expect(getByTestId("gacha-detail-hero").textContent).toContain(" – ");
    expect(getByTestId("gacha-detail-hero").textContent).not.toContain("·");
  });

  it("ends the chip and the countdown together at exactly the end", async () => {
    const { getByTestId, queryByTestId } = renderHero(now - day, now + 2000);

    expect(getByTestId("gacha-detail-status").textContent).toBe("Current Gacha");
    expect(getByTestId("gacha-detail-countdown")).toBeTruthy();

    await vi.advanceTimersByTimeAsync(2000);
    expect(getByTestId("gacha-detail-status").textContent).toBe("Ended");
    expect(queryByTestId("gacha-detail-countdown")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows a running chip and a countdown together without a start", () => {
    const { getByTestId } = render(GachaDetailHero, {
      gacha: { name: "No start", startAt: null, endAt: now + day } as unknown as GachaDetail,
      gachaId: "900",
      region: "jp",
      uiLocale: "en",
      labels
    });

    expect(getByTestId("gacha-detail-status").textContent).toBe("Current Gacha");
    expect(getByTestId("gacha-detail-countdown").textContent).toContain("Ends In");
  });

  it("counts down to the end while the gacha runs and keeps ticking", async () => {
    const { getByTestId } = renderHero(now - day, now + 3 * day + 2 * 3_600_000);

    const countdown = getByTestId("gacha-detail-countdown");
    expect(countdown.textContent).toContain("Ends In");
    expect(countdown.textContent).toMatch(/3\s*Day/);
    expect(countdown.textContent).toMatch(/02\s*Hour/);

    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(getByTestId("gacha-detail-countdown").textContent).toMatch(/01\s*Hour/);
  });

  it("counts down to the start of an upcoming gacha", () => {
    const { getByTestId } = renderHero(now + day, now + 2 * day);

    expect(getByTestId("gacha-detail-status").textContent).toBe("Upcoming");
    expect(getByTestId("gacha-detail-countdown").textContent).toContain("Starts In");
  });

  it("has no countdown after the end", () => {
    const { getByTestId, queryByTestId } = renderHero(now - 3 * day, now - day);

    expect(getByTestId("gacha-detail-status").textContent).toBe("Ended");
    expect(queryByTestId("gacha-detail-countdown")).toBeNull();
  });

  it("shows a permanent gacha's period without a countdown to its placeholder end", () => {
    const { getByTestId, queryByTestId } = renderHero(now - day, Date.UTC(2099, 0, 1));

    expect(getByTestId("gacha-detail-hero").textContent).toContain("– Permanent");
    expect(queryByTestId("gacha-detail-countdown")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("falls back to the id title without a name", () => {
    const { getByRole } = renderHero(now - day, now + day, null);

    expect(getByRole("heading", { level: 1, name: "Gacha 900" })).toBeTruthy();
  });
});
