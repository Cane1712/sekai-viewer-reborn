import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#content/lib/icons/mdi.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/gacha/jp/5"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import GachaPage from "./+page.svelte";

type PageData = ComponentProps<typeof GachaPage>["data"];

const gacha = {
  id: "5",
  gachaType: "ceil",
  name: "Test Gacha",
  assetBundleName: "ab_gacha_5",
  summary: null,
  startAt: 1_700_000_000_000,
  endAt: 1_700_500_000_000,
  costResourceType: null,
  costResourceId: null,
  costCount: null,
  gachaPickups: [{ cardId: "3", weight: 1 }],
  gachaCardRarityRates: [
    { cardRarityType: "rarity_2", rate: 88.5, lotteryType: "normal" },
    { cardRarityType: "rarity_3", rate: 8.5, lotteryType: "normal" },
    { cardRarityType: "rarity_4", rate: 3, lotteryType: "normal" }
  ],
  gachaBehaviors: [
    {
      id: "1",
      gachaBehaviorType: "normal",
      gachaSpinnableType: "any",
      costResourceType: "jewel",
      costResourceQuantity: 300,
      costResourceId: null,
      costResourceAssetBundleName: null,
      resourceCategory: "consume_resource",
      spinCount: 1,
      executeLimit: null,
      priority: 1
    },
    {
      id: "2",
      gachaBehaviorType: "over_rarity_3_once",
      gachaSpinnableType: "any",
      costResourceType: "jewel",
      costResourceQuantity: 3000,
      costResourceId: null,
      costResourceAssetBundleName: null,
      resourceCategory: "consume_resource",
      spinCount: 10,
      executeLimit: null,
      priority: 2
    }
  ],
  gachaDetails: [],
  gachaInformation: { summary: "Summary text", description: "Description text" },
  gachaCeilItemId: "7",
  wishFixedSelectCount: null,
  wishLimitedSelectCount: null,
  wishSelectCount: null,
  isShowPeriod: true
};

const poolCard = (cardId: string, rarityType: string, title: string, probability: number) => ({
  cardId,
  weight: 1,
  isWish: false,
  title,
  assetBundleName: `res001_no00${cardId}`,
  attr: "cool",
  rarityType,
  initialSpecialTrainingStatus: null,
  probability,
  probabilityByLotteryType: { normal: probability },
  probabilitySegments: [
    { lotteryType: "normal", probability, selectCount: null, conditional: false }
  ],
  diagnostic: "none"
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        cards: [
          poolCard("1", "rarity_2", "Two", 88.5),
          poolCard("2", "rarity_3", "Three", 8.5),
          poolCard("3", "rarity_4", "Four", 3)
        ]
      })
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pickupCards = [
  {
    cardId: "3",
    weight: 1,
    title: "Four",
    assetBundleName: "res001_no003",
    attr: "cool",
    rarityType: "rarity_4",
    initialSpecialTrainingStatus: null
  }
];

const renderPage = (
  payload: unknown = { gacha, error: null, pickupCards },
  regions: string[] = ["jp"]
) =>
  render(GachaPage, {
    data: {
      gachaId: "5",
      region: "jp",
      regionLabel: "Japanese",
      gachaPayload: Promise.resolve(payload),
      availableRegions: Promise.resolve(regions),
      ceilItem: Promise.resolve({ id: 7, name: "Seal", assetbundleName: "ceil_item" }),
      screenImages: Promise.resolve({
        bg: ["gacha/ab_gacha_5/screen/texture/bg_gacha5_1.webp"],
        img: [],
        card: [],
        cardname: []
      })
    } as unknown as PageData,
    params: { region: "jp", id: "5" },
    form: null
  } as never);

describe("classic gacha page", () => {
  it("renders the classic info rows, image tabs and rates", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { level: 1, name: "Test Gacha" })).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "Gacha images" });
    expect(within(tabs).getByRole("tab", { name: "Banner & Logo" })).toBeTruthy();
    expect(await within(tabs).findByRole("tab", { name: "Background" })).toBeTruthy();
    expect(screen.getByText("Ceiling")).toBeTruthy();
    expect((await screen.findByAltText("Seal")).getAttribute("src")).toContain(
      "thumbnail/gacha_item/ceil_item.webp"
    );
    expect(screen.getByText("Normal Roll Rate")).toBeTruthy();
    expect(screen.getByText("Guaranteed Roll Rate")).toBeTruthy();
    expect(screen.getAllByText("88.5 %").length).toBe(1);
    expect(screen.getByText("97.0 %")).toBeTruthy();
    expect(screen.getByText("ab_gacha_5")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Show card probability notes" }));
    expect(await screen.findByRole("dialog", { name: "Card probabilities" })).toBeTruthy();
  });

  it("opens the summary and the pick-up cards", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Test Gacha" });
    const [summaryButton] = screen.getAllByRole("button", { name: "Show" });
    await fireEvent.click(summaryButton!);
    const summary = await screen.findByRole("dialog", { name: "Summary" });
    expect(within(summary).getByText("Summary text")).toBeTruthy();
    await fireEvent.keyDown(summary, { key: "Escape" });

    const pickupRow = screen.getByText("Pick-up Member").closest("dl");
    const pickupButton = within(pickupRow as HTMLElement).getByRole("button", { name: "Show" });
    await waitFor(() => expect(screen.queryByText("Loading the card pool.")).toBeNull());
    await fireEvent.click(pickupButton);
    const cards = await screen.findByRole("dialog", { name: "Gacha Cards" });
    const link = within(cards).getByRole("link");
    expect(link.getAttribute("href")).toBe("/classic/card/jp/3");
    // The endpoint's probability, then the guaranteed share on a second line.
    expect(within(cards).getByText("3.00% Guaranteed Roll Rate: 3.00%")).toBeTruthy();
  });

  it("simulates draws and resets the statistics", async () => {
    renderPage();
    const ten = await screen.findByRole("button", { name: "Guaranteed (3★) Draw 10" });
    await waitFor(() => expect((ten as HTMLButtonElement).disabled).toBe(false));
    await fireEvent.click(ten);
    await fireEvent.click(screen.getByRole("button", { name: "Normal Draw 1" }));

    expect(screen.getByText("Total: 11")).toBeTruthy();
    expect(screen.getByText("Jewel: 3300")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Last draw" }).querySelectorAll("li").length).toBe(1);

    await fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("Total: 0")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Last draw" })).toBeNull();
  });

  it("shows the missing, elsewhere and failed states", async () => {
    renderPage({ gacha: null, error: null, pickupCards: [] });
    expect(await screen.findByText("Gacha 5 does not exist in this region.")).toBeTruthy();
    cleanup();
    renderPage({ gacha: null, error: null, pickupCards: [] }, ["en"]);
    const elsewhere = await screen.findByRole("link", { name: /English|en/i });
    expect(elsewhere.getAttribute("href")).toBe("/classic/gacha/en/5");
    cleanup();
    renderPage({ gacha: null, error: "failed", pickupCards: [] });
    expect(await screen.findByText(/could not|failed/i)).toBeTruthy();
  });
});
