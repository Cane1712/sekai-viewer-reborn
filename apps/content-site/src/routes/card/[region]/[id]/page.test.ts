import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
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
  sidebarCollapsed: false,
  dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES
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

// The thumbnail's frame, stars, and attribute appear once its art has loaded.
const loadedThumbnail = async (): Promise<HTMLElement> => {
  const thumbnail = screen.getByTestId("card-detail-thumbnail");
  await fireEvent.load(thumbnail.querySelector("img")!);
  return thumbnail;
};
const backdrop = () => screen.getByTestId("detail-hero-backdrop");

describe("card detail hero", () => {
  it("names the card over its full art and frames the thumbnail beside the text", async () => {
    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: card.title })).toBeTruthy();
    // The full art behind the text is unframed; the thumbnail carries the frame.
    expect(backdrop().querySelector('img[src*="/card_normal.webp"]')).not.toBeNull();
    expect(backdrop().querySelector('img[src*="cardFrame_"]')).toBeNull();
    // The thumbnail's frame is there before its art has loaded.
    expect(
      screen.getByTestId("card-detail-thumbnail").querySelector('img[src$="/cardFrame_S_4.png"]')
    ).not.toBeNull();
    const thumbnail = await loadedThumbnail();
    expect(thumbnail.querySelector('img[src$="/cardFrame_S_4.png"]')).not.toBeNull();
    expect(thumbnail.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
  });

  it("renders a payload resolved on the server at once and preloads the hero art", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(CardPage, {
      data: {
        ...createPageData(),
        cardPayload: { card, debugCardJson: null, error: null },
        unitProfiles: { street: "Vivid BAD SQUAD" }
      }
    });

    expect(screen.getByRole("heading", { level: 1, name: card.title })).toBeTruthy();
    expect(screen.getByTestId("card-detail-unit").textContent).toContain("Vivid BAD SQUAD");
    const artUrl = backdrop().querySelector("img")!.getAttribute("src");
    expect(artUrl).toContain("/card_normal.webp");
    const preload = document.head.querySelector('link[rel="preload"][as="image"]');
    expect(preload?.getAttribute("href")).toBe(artUrl);
    expect(preload?.getAttribute("fetchpriority")).toBe("high");
  });

  it("keeps a card out of indexes only when it does not exist, not when the load failed", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const robots = () => document.head.querySelector('meta[name="robots"]');

    const failed = render(CardPage, {
      data: {
        ...createPageData(),
        cardPayload: { card: null, debugCardJson: null, error: "Failed to load" }
      }
    });
    expect(screen.getByText("Failed to load")).toBeTruthy();
    expect(robots()).toBeNull();
    failed.unmount();

    render(CardPage, {
      data: { ...createPageData(), cardPayload: { card: null, debugCardJson: null, error: null } }
    });
    expect(robots()?.getAttribute("content")).toBe("noindex");
  });

  it("shows the current region in the header while the other regions load", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(CardPage, {
      data: {
        ...createPageData(),
        cardPayload: { card, debugCardJson: null, error: null },
        availableRegions: new Promise<never>(() => undefined)
      }
    });

    expect(
      document.querySelector('[data-region-option][data-region-active="true"]')
    ).not.toBeNull();
  });

  it("switches the art and the framed thumbnail to trained stars", async () => {
    await renderPage();

    await fireEvent.click(screen.getByRole("tab", { name: cardMessages["cardAssetTabs.trained"] }));
    expect(backdrop().querySelector('img[src*="/card_after_training."]')).not.toBeNull();
    const thumbnail = await loadedThumbnail();
    expect(thumbnail.querySelector('img[src*="_after_training."]')).not.toBeNull();
    expect(
      thumbnail.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
    ).toHaveLength(4);
  });

  it("frames a birthday card with one birthday icon and no trained tab", async () => {
    await renderPage(
      createPageData("1501", { pageCard: { ...card, rarityType: "rarity_birthday" } })
    );

    const thumbnail = await loadedThumbnail();
    expect(thumbnail.querySelector('img[src$="/cardFrame_S_bd.png"]')).not.toBeNull();
    expect(thumbnail.querySelectorAll('image[href*="/rarity_"]')).toHaveLength(1);
    expect(thumbnail.querySelector('image[href$="/rarity_birthday.png"]')).not.toBeNull();
    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.trained"] })).toBeNull();
  });

  it("falls back to the normal art for an untrainable card opened as trained", async () => {
    await renderPage(
      createPageData("1501", { pageCard: { ...card, rarityType: "rarity_2" }, trained: true })
    );

    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.trained"] })).toBeNull();
    expect(screen.queryByRole("tab", { name: cardMessages["cardAssetTabs.normal"] })).toBeNull();
    expect(backdrop().querySelector('img[src*="/card_normal."]')).not.toBeNull();
    const thumbnail = await loadedThumbnail();
    expect(thumbnail.querySelector('img[src$="/cardFrame_S_2.png"]')).not.toBeNull();
    expect(thumbnail.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(2);
    expect(thumbnail.querySelector('image[href$="/rarity_star_afterTraining.png"]')).toBeNull();
  });

  it("opens the card gallery from the hero", async () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 200 }))
    );
    await renderPage();

    await fireEvent.click(screen.getByRole("button", { name: messages["cardGallery.button"]! }));
    const dialog = screen.getByRole("dialog", { name: card.title });
    const strip = await within(dialog).findByRole("list", {
      name: commonMessages["gallery.thumbnails"]
    });
    // Six kinds of art for both the normal and the trained version.
    expect(within(strip).getAllByRole("button")).toHaveLength(12);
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
