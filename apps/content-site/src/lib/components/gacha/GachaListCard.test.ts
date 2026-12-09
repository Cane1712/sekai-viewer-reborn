import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GachaListCard from "./GachaListCard.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const displaySettings = vi.hoisted(() => ({ mosaickedSpoilerContent: false }));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => displaySettings
}));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  vi.stubGlobal("IntersectionObserver", undefined);
  displaySettings.mosaickedSpoilerContent = false;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderCard = (startAt: number, endAt: number) =>
  render(GachaListCard, {
    region: "jp",
    item: {
      id: "900",
      title: "Spark the Pulse Gacha",
      gachaType: "normal",
      assetBundleName: "ab_spark",
      startAt,
      endAt
    },
    currentGachaLabel: "Current Gacha",
    upcomingGachaLabel: "Upcoming",
    permanentLabel: "Permanent",
    spoilerContentLabel: "Spoiler",
    uiLocale: "en",
    idLabel: "#"
  });

describe("GachaListCard", () => {
  it("shows the home banner with the logo as its fallback", () => {
    const { container } = renderCard(now - day, now + day);

    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/home/banner/banner_gacha900/banner_gacha900.webp"
    );
  });

  it("marks a running gacha, puts its id above the title, and lists its short period", () => {
    const { getByRole } = renderCard(now - day, now + day);

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/gacha/jp/900");
    expect(link.querySelector(".badge")?.textContent).toBe("Current Gacha");
    const heading = link.querySelector("h2");
    const idLine = heading?.parentElement?.nextElementSibling;
    expect(heading?.parentElement?.previousElementSibling).toBeNull();
    expect(idLine?.textContent).toBe("#900");
    expect(idLine?.className).toContain("order-first");
    expect(link.textContent).toContain("12/05 – 12/07");
    expect(link.textContent?.match(/#900/g)).toHaveLength(1);
  });

  it("marks an upcoming gacha", () => {
    const { getByRole } = renderCard(now + day, now + 2 * day);

    expect(getByRole("link").querySelector(".badge")?.textContent).toBe("Upcoming");
  });

  it("has no chip once the gacha has ended", () => {
    const { getByRole } = renderCard(now - 3 * day, now - day);

    expect(getByRole("link").querySelector(".badge")).toBeNull();
  });

  it("shows the start and the permanent wording for a gacha without an end", () => {
    const { getByRole } = renderCard(now - day, Date.UTC(2099, 0, 1));

    expect(getByRole("link").textContent).toContain("12/05 – Permanent");
  });

  it("hides a mosaicked upcoming gacha until it is revealed", () => {
    displaySettings.mosaickedSpoilerContent = true;
    const { getByRole, queryByRole } = renderCard(now + day, now + 2 * day);

    expect(queryByRole("heading")).toBeNull();
    expect(getByRole("link").textContent).toContain("Spoiler");
  });
});
