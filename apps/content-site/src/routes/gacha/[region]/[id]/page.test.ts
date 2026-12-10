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

describe("gacha detail Overview layout", () => {
  const behavior = (gachaBehaviorType: string, priority: number) => ({
    id: String(priority),
    gachaBehaviorType,
    gachaSpinnableType: "any",
    costResourceType: "jewel",
    costResourceQuantity: 300,
    costResourceId: null,
    costResourceAssetBundleName: null,
    resourceCategory: null,
    spinCount: 1,
    executeLimit: null,
    priority
  });

  const renderOverview = async (overrides: Partial<GachaDetail> = {}) => {
    const gacha = {
      ...createGacha(null),
      summary: "A limited pick-up.",
      gachaBehaviors: [behavior("normal", 1), behavior("over_rarity_3_once", 2)],
      ...overrides
    } as unknown as GachaDetail;
    render(GachaDetailPage, {
      data: {
        ...createData(null),
        gachaPayload: Promise.resolve({ gacha, error: null, pickupCards: [] })
      } as unknown as PageData
    });
    await screen.findByRole("tablist");
  };

  const orderOf = (element: Element): string | undefined =>
    element.className.split(" ").find((name) => /^order-\d$/.test(name));

  it("puts the costs under the pick-up and the summary last in the wide column from lg", async () => {
    await renderOverview();

    const overview = screen.getByTestId("gacha-overview");
    expect(overview.className).toContain("lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]");
    const main = screen.getByTestId("gacha-overview-main");
    const side = screen.getByTestId("gacha-overview-side");
    // The columns only exist from lg; below it their children join one column.
    expect(main.className).toContain("contents");
    expect(main.className).toContain("lg:flex");
    expect(side.className).toContain("contents");

    const pickup = screen.getByTestId("gacha-overview-pickup");
    const costs = screen.getByTestId("gacha-overview-costs");
    const summary = screen.getByTestId("gacha-overview-summary");
    const rates = screen.getByTestId("gacha-overview-rates");
    const info = screen.getByTestId("gacha-overview-info");
    expect(within(costs).getByTestId("gacha-behavior-tiers")).toBeTruthy();
    expect(summary.textContent).toContain("A limited pick-up.");
    expect(within(info).getByTestId("gacha-info-list")).toBeTruthy();

    // From lg: pick-up, costs, then summary in the wide column; rates and info in the narrower one.
    expect(Array.from(main.children)).toEqual([pickup, costs, summary]);
    expect(Array.from(side.children)).toEqual([rates, info]);

    // Below lg the order stays pick-up, summary, rates, costs, info.
    expect([pickup, summary, rates, costs, info].map(orderOf)).toEqual([
      "order-1",
      "order-2",
      "order-3",
      "order-4",
      "order-5"
    ]);
    for (const item of [pickup, summary, rates, costs, info]) {
      expect(item.className).toContain("lg:order-0");
    }
  });

  it("keeps the cards in their columns for a gacha without behaviours or a summary", async () => {
    await renderOverview({ gachaBehaviors: [], summary: null });

    // An empty behaviour list still shows the costs card, with its empty state.
    expect(screen.queryByTestId("gacha-overview-summary")).toBeNull();
    expect(screen.queryByTestId("gacha-behavior-tiers")).toBeNull();
    const main = screen.getByTestId("gacha-overview-main");
    const side = screen.getByTestId("gacha-overview-side");
    expect(Array.from(main.children)).toEqual([
      screen.getByTestId("gacha-overview-pickup"),
      screen.getByTestId("gacha-overview-costs")
    ]);
    expect(Array.from(side.children)).toEqual([
      screen.getByTestId("gacha-overview-rates"),
      screen.getByTestId("gacha-overview-info")
    ]);
  });

  it("lays the cost tiers out in two columns and the info card as compact lines from lg", async () => {
    await renderOverview();

    expect(screen.getByTestId("gacha-behavior-tiers").className).toContain("lg:grid-cols-2");
    const row = screen.getByTestId("gacha-info-list").firstElementChild;
    expect(row?.className).toContain("lg:flex");
    expect(row?.className).toContain("lg:justify-between");
    expect(row?.querySelector("dd")?.className).toContain("lg:text-end");
  });

  it("keeps a single cost tier at full width", async () => {
    await renderOverview({ gachaBehaviors: [behavior("normal", 1)] });

    expect(screen.getByTestId("gacha-behavior-tiers").className).not.toContain("lg:grid-cols-2");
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
