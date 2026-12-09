import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GachaDetail } from "#lib/domain/gacha-detail.js";
import GachaDetailPage from "./+page.svelte";
import type { PageData } from "./$types";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test"
}));

vi.mock("$app/state", () => ({ page: { data: { uiLocale: "en" } } }));

const messages = {
  "gachaTab.overview": "Overview",
  simulatorTitle: "Gacha Simulator",
  gachaDescription: "Description",
  "gallery.button": "Gallery",
  "gallery.thumbnails": "All images",
  "gachaAssetTabs.logo": "Logo",
  "assetTab.banner": "Banner",
  "assetTab.background": "Background"
};

const createGacha = (description: string | null): GachaDetail =>
  ({
    id: "900",
    gachaType: "normal",
    name: "Spark the Pulse",
    assetBundleName: "ab_spark",
    summary: null,
    startAt: Date.UTC(2026, 10, 30),
    endAt: Date.UTC(2026, 11, 10),
    costResourceType: null,
    costResourceId: null,
    costCount: null,
    gachaPickups: [],
    gachaCardRarityRates: [],
    gachaBehaviors: [],
    gachaDetails: [],
    gachaInformation: description === null ? null : { summary: null, description },
    gachaCeilItemId: null,
    wishFixedSelectCount: null,
    wishLimitedSelectCount: null,
    wishSelectCount: null,
    isShowPeriod: true
  }) as unknown as GachaDetail;

const createData = (description: string | null, gachaId = "900") =>
  ({
    gachaId,
    region: "jp",
    regionLabel: "Japan",
    uiLocale: "en",
    i18nMessages: messages,
    gachaUnavailableInCurrentRegionMessage: "",
    failedToLoadGachaDataMessage: "",
    availableRegions: Promise.resolve(["jp"]),
    gachaPayload: Promise.resolve({
      gacha: createGacha(description),
      error: null,
      pickupCards: []
    })
  }) as unknown as PageData;

const renderPage = async (description: string | null) => {
  const result = render(GachaDetailPage, { data: createData(description) });
  await screen.findByRole("tablist");
  return result;
};

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent?.trim());
const selectedTab = () =>
  screen.getAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true");
const panel = (name: string) =>
  document.getElementById(`gacha-detail-panel-${name}`) as HTMLElement;

describe("gacha detail tabs", () => {
  it("starts on Overview with a roving tabindex and hidden panels", async () => {
    await renderPage("Long text");

    expect(tabNames()).toEqual(["Overview", "Gacha Simulator", "Description"]);
    expect(selectedTab()?.textContent?.trim()).toBe("Overview");
    expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("tabindex"))).toEqual([
      "0",
      "-1",
      "-1"
    ]);
    expect(panel("overview").hidden).toBe(false);
    expect(panel("simulator").hidden).toBe(true);
    expect(panel("images")).toBeNull();
    expect(panel("description").hidden).toBe(true);
  });

  it("moves with the arrow, Home, and End keys and keeps hidden panels mounted", async () => {
    await renderPage("Long text");
    const [overview] = screen.getAllByRole("tab");

    await fireEvent.keyDown(overview!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe("Gacha Simulator");
    expect(document.activeElement).toBe(selectedTab());
    expect(selectedTab()?.getAttribute("tabindex")).toBe("0");
    expect(panel("simulator").hidden).toBe(false);
    expect(panel("overview").hidden).toBe(true);
    expect(panel("overview").childElementCount).toBeGreaterThan(0);

    await fireEvent.keyDown(selectedTab()!, { key: "End" });
    expect(selectedTab()?.textContent?.trim()).toBe("Description");

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe("Overview");

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowLeft" });
    expect(selectedTab()?.textContent?.trim()).toBe("Description");

    await fireEvent.keyDown(selectedTab()!, { key: "Home" });
    expect(selectedTab()?.textContent?.trim()).toBe("Overview");
    expect(panel("overview").hidden).toBe(false);
  });

  it("has no Description tab without description text", async () => {
    await renderPage(null);

    expect(tabNames()).toEqual(["Overview", "Gacha Simulator"]);
    expect(panel("description")).toBeNull();

    await fireEvent.keyDown(screen.getAllByRole("tab")[0]!, { key: "End" });
    expect(selectedTab()?.textContent?.trim()).toBe("Gacha Simulator");
  });

  it("marks the description toggle as a button with its expanded state", async () => {
    await renderPage("x".repeat(200));

    const toggle = panel("description").querySelector("button");
    expect(toggle?.getAttribute("type")).toBe("button");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(toggle!);
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
  });

  it("returns to Overview and collapses the description for another gacha", async () => {
    const { rerender } = await renderPage("x".repeat(200));
    await fireEvent.click(screen.getByRole("tab", { name: "Description" }));
    await fireEvent.click(panel("description").querySelector("button")!);
    expect(selectedTab()?.textContent?.trim()).toBe("Description");

    await rerender({ data: createData("y".repeat(200), "901") });
    await screen.findByRole("tablist");
    expect(selectedTab()?.textContent?.trim()).toBe("Overview");
    expect(panel("description").querySelector("button")?.getAttribute("aria-expanded")).toBe(
      "false"
    );
  });
});

describe("gacha detail gallery", () => {
  it("opens the logo, banner, and background from the hero", async () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    await renderPage(null);

    await fireEvent.click(screen.getByRole("button", { name: "Gallery" }));
    const dialog = screen.getByRole("dialog", { name: "Spark the Pulse" });
    const strip = within(dialog).getByRole("list", { name: "All images" });
    expect(
      within(strip)
        .getAllByRole("button")
        .map((thumb) => thumb.getAttribute("aria-label"))
    ).toEqual(["Logo", "Banner", "Background"]);
    expect(within(dialog).getByRole("img").getAttribute("src")).toContain(
      "/gacha/ab_spark/logo/logo.webp"
    );
  });
});
