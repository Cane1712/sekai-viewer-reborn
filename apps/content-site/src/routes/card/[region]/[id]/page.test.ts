import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardDetail } from "#lib/domain/card-detail.js";
import cardMessages from "../../../../../../../packages/i18n-source/content-site/card.json";
import commonMessages from "../../../../../../../packages/i18n-source/content-site/common.json";
import CardPage from "./+page.svelte";
import type { PageData } from "./$types";

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_SEKAI_I18N_BASE_URL: "",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "",
  PUBLIC_TOOLS_SITE_BASE_URL: ""
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const messages: Record<string, string> = { ...commonMessages, ...cardMessages };

const card: CardDetail = {
  id: "1501",
  title: "Holding the Heat",
  assetBundleName: "res012_no058",
  attr: "cool",
  rarityType: "rarity_4",
  maxLevel: 50,
  trainingMaxLevel: 60,
  maxSkillLevel: 4,
  character: { id: 12, firstName: "Aoyagi", givenName: "Toya", unit: "street" },
  supportUnit: "none",
  cardSupplyType: "term_limited",
  cardSupplyAssetBundleName: null,
  initialSpecialTrainingStatus: null,
  releaseAt: Date.UTC(2026, 10, 30, 2),
  archivePublishedAt: null,
  seq: null,
  flavorText: null,
  gachaPhrase: "A line for the gacha",
  skill: null
};

const createPageData = (
  cardId = "1501",
  { pageCard = card, trained = false }: { pageCard?: CardDetail; trained?: boolean } = {}
): PageData => ({
  cardId,
  region: "jp",
  regionLabel: "JP",
  trained,
  seo: null,
  cardUnavailableInCurrentRegionMessage: "Card unavailable in this region.",
  failedToLoadCardDataMessage: "Failed to load card.",
  availableRegions: Promise.resolve(["jp"]),
  cardPayload: Promise.resolve({ card: pageCard, debugCardJson: null, error: null }),
  params: Promise.resolve({
    parameters: [],
    specialTrainingBonus: { performance: 0, technique: 0, stamina: 0, total: 0 }
  }),
  episodes: Promise.resolve([]),
  relatedEvents: Promise.resolve([]),
  gachas: Promise.resolve([]),
  unitProfiles: Promise.resolve({ street: "Vivid BAD SQUAD" }),
  i18nMessages: messages,
  uiLocale: "en",
  preferredRegion: "jp",
  globalNotices: [],
  siteVersion: "test",
  sidebarCollapsed: false
});

const tabs = () => screen.getAllByRole("tab").filter((tab) => tab.id.startsWith("card-detail-"));
const tabNames = () => tabs().map((tab) => tab.textContent?.trim());
const selectedTab = () => tabs().find((tab) => tab.getAttribute("aria-selected") === "true");
const panel = (name: string) => document.getElementById(`card-detail-panel-${name}`) as HTMLElement;

const renderPage = async (data: PageData = createPageData()) => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const result = render(CardPage, { data });
  await screen.findByRole("tablist", { name: card.title });
  return result;
};

// The frame, stars, and attribute appear once the art has loaded.
const loadedArt = async (): Promise<HTMLElement> => {
  const art = screen.getByTestId("card-detail-art");
  await fireEvent.load(art.querySelector("img")!);
  return art;
};

describe("card detail hero", () => {
  it("names the card in the page heading and frames the main art", async () => {
    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: card.title })).toBeTruthy();
    expect(
      screen.getByTestId("card-detail-art").querySelector('img[src$="/cardFrame_L_4.png"]')
    ).toBeNull();
    const art = await loadedArt();
    expect(art.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
    expect(art.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
  });

  it("draws the frame once the art has finally failed", async () => {
    await renderPage();
    vi.useFakeTimers();
    try {
      const art = screen.getByTestId("card-detail-art");
      // The first try and both delayed retries fail; there is no fallback source.
      for (const delay of [0, 400, 1100]) {
        await vi.advanceTimersByTimeAsync(delay);
        expect(art.querySelector('img[src$="/cardFrame_L_4.png"]')).toBeNull();
        await fireEvent.error(art.querySelector("img")!);
      }

      expect(art.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
      expect(art.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
      expect(art.querySelector('image[href*="icon_attribute_"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("switches the framed art to trained stars", async () => {
    await renderPage();

    await fireEvent.click(screen.getByRole("tab", { name: cardMessages["cardAssetTabs.trained"] }));
    const art = await loadedArt();
    expect(art.querySelector('img[src*="/card_after_training."]')).not.toBeNull();
    expect(art.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')).toHaveLength(4);
  });

  it("frames a birthday card with one birthday icon and no trained tab", async () => {
    await renderPage(
      createPageData("1501", { pageCard: { ...card, rarityType: "rarity_birthday" } })
    );

    const art = await loadedArt();
    expect(art.querySelector('img[src$="/cardFrame_L_bd.png"]')).not.toBeNull();
    expect(art.querySelectorAll('image[href*="/rarity_"]')).toHaveLength(1);
    expect(art.querySelector('image[href$="/rarity_birthday.png"]')).not.toBeNull();
    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.trained"] })).toBeNull();
  });

  it("falls back to the normal art for an untrainable card opened as trained", async () => {
    await renderPage(
      createPageData("1501", { pageCard: { ...card, rarityType: "rarity_2" }, trained: true })
    );

    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.trained"] })).toBeNull();
    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.normal"] })).toBeNull();
    const art = await loadedArt();
    expect(art.querySelector('img[src*="/card_normal."]')).not.toBeNull();
    expect(art.querySelector('img[src$="/cardFrame_L_2.png"]')).not.toBeNull();
    expect(art.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(2);
    expect(art.querySelector('image[href$="/rarity_star_afterTraining.png"]')).toBeNull();
  });

  it("keeps in the info card only what the hero does not show", async () => {
    await renderPage();

    const info = await screen.findByRole("heading", { level: 2, name: cardMessages.cardInfoTitle });
    const infoCard = info.closest("article") as HTMLElement;
    expect(within(infoCard).getByText("A line for the gacha")).toBeTruthy();
    expect(within(infoCard).getByText("res012_no058")).toBeTruthy();
    expect(within(infoCard).queryByText(card.title)).toBeNull();
    expect(within(infoCard).queryByText("#1501")).toBeNull();
    expect(within(infoCard).queryByText("Aoyagi Toya")).toBeNull();
    expect(within(infoCard).queryByText(commonMessages.typeLabel)).toBeNull();
    expect(within(infoCard).queryByText(cardMessages.releaseAtLabel)).toBeNull();
  });
});

describe("card detail tabs", () => {
  it("starts on Overview with a roving tabindex and focusable, hidden panels", async () => {
    await renderPage();

    expect(tabNames()).toEqual([
      cardMessages["cardTab.overview"],
      cardMessages.cardStatsTitle,
      cardMessages.cardEpisodesTitle,
      cardMessages["cardTab.related"]
    ]);
    expect(tabs().map((tab) => tab.getAttribute("tabindex"))).toEqual(["0", "-1", "-1", "-1"]);
    for (const name of ["overview", "stats", "episodes", "related"]) {
      expect(panel(name).getAttribute("role")).toBe("tabpanel");
      expect(panel(name).getAttribute("tabindex")).toBe("0");
      expect(panel(name).hidden).toBe(name !== "overview");
    }
  });

  it("moves with the arrow, Home, and End keys and keeps hidden panels mounted", async () => {
    await renderPage();
    const [overview] = tabs();

    await fireEvent.keyDown(overview!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages.cardStatsTitle);
    expect(document.activeElement).toBe(selectedTab());
    expect(panel("stats").hidden).toBe(false);
    expect(panel("overview").hidden).toBe(true);
    expect(panel("overview").childElementCount).toBeGreaterThan(0);

    await fireEvent.keyDown(selectedTab()!, { key: "End" });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.related"]);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.overview"]);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowLeft" });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.related"]);

    await fireEvent.keyDown(selectedTab()!, { key: "Home" });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.overview"]);
  });

  it("returns to Overview for another card", async () => {
    const { rerender } = await renderPage();
    await fireEvent.click(screen.getByRole("tab", { name: cardMessages["cardTab.related"] }));
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.related"]);

    await rerender({ data: createPageData("1502") });
    await screen.findByRole("tablist", { name: card.title });
    expect(selectedTab()?.textContent?.trim()).toBe(cardMessages["cardTab.overview"]);
  });

  it("keeps the headings that repeat a tab label for assistive technology only", async () => {
    await renderPage();

    await vi.waitFor(() => {
      for (const id of ["card-stats-title", "card-episodes-title"]) {
        const heading = document.getElementById(id);
        expect(heading?.tagName).toBe("H2");
        expect(heading?.className).toBe("sr-only");
      }
    });
    expect(
      within(panel("related")).getByRole("heading", {
        name: cardMessages.cardRelatedEventsTitle,
        hidden: true
      }).className
    ).not.toContain("sr-only");
  });
});
