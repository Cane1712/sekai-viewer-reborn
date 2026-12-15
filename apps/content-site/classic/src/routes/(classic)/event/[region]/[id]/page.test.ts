import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test",
  PUBLIC_TOOLS_SITE_BASE_URL: "https://site.test",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "https://site.test"
}));
const settings = vi.hoisted(() => ({ contentDisplay: { showSpoilerContent: false } }));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => settings
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/event/jp/120"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import EventPage from "./+page.svelte";
import type { PageData } from "./$types";

const event = {
  id: "120",
  title: "Take the Best Shot",
  unit: "none",
  unitName: null,
  eventType: "cheerful_carnival",
  eventPointIcon: null,
  bgmAssetbundleName: "event/event_bestshot_2024/bgm/event_bestshot_2024_top",
  startAt: 1_706_698_800_000,
  endAt: 1_707_393_599_000,
  assetBundleName: "event_bestshot_2024",
  bannerGameCharacter: null,
  virtualLive: null
};

const times = {
  startAt: 1_706_698_800_000,
  aggregateAt: 1_707_393_599_000,
  closedAt: 1_707_544_799_000,
  rankingAnnounceAt: 1_707_394_199_000,
  distributionStartAt: 1_707_443_999_000
};

const deckBonus = (
  gameCharacterId: number | null,
  gameCharacterUnitId: number | null,
  cardAttr: string | null,
  bonusRate: number
) => ({
  gameCharacterId,
  gameCharacterUnitId,
  unit: null,
  firstName: null,
  givenName: null,
  colorCode: null,
  cardAttr,
  bonusRate
});

const relatedData = {
  bonuses: {
    deckBonuses: [
      deckBonus(null, null, "mysterious", 25),
      deckBonus(6, 6, "mysterious", 50),
      deckBonus(6, 6, null, 25),
      deckBonus(9, 9, "mysterious", 50),
      deckBonus(9, 9, null, 25)
    ],
    rarityBonusRates: [],
    cardBonusLimits: [],
    honorBonusCount: 0,
    mySekaiFixtureBonusLimitCount: 0
  },
  honorBonusesLoadFailed: false,
  cards: [
    {
      cardId: "861",
      title: "Chocolate",
      assetBundleName: "res009_no033",
      attr: "mysterious",
      rarityType: "rarity_4",
      initialSpecialTrainingStatus: null,
      bonusRate: 20,
      leaderBonusRate: 0
    }
  ],
  musics: [],
  rewardRanges: [],
  rewardRangesHasMore: null
};

const boostCard = (cardId: number, attr: string, rarityType: string, minBonus: number) => ({
  cardId,
  characterId: 9,
  attr,
  rarityType,
  assetBundleName: `res009_no0${cardId}`,
  title: `Card ${cardId}`,
  initialSpecialTrainingStatus: null,
  minBonus,
  maxBonus: minBonus + 15
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json([
        boostCard(861, "mysterious", "rarity_4", 80),
        boostCard(700, "cool", "rarity_4", 35),
        boostCard(701, "mysterious", "rarity_3", 55)
      ])
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  settings.contentDisplay.showSpoilerContent = false;
});

const renderPage = (
  payload: unknown = { event, relatedData, debugEventJson: null, error: null },
  availableRegions: string[] = ["jp"]
) =>
  render(EventPage, {
    data: {
      eventId: "120",
      region: "jp",
      regionLabel: "Japan",
      seo: null,
      availableRegions: Promise.resolve(availableRegions),
      eventPayload: Promise.resolve(payload),
      unitProfiles: Promise.resolve({}),
      comments: null,
      times: Promise.resolve(times),
      honorBonusLeaders: Promise.resolve(null),
      rankingRewards: Promise.resolve([
        {
          id: 1,
          fromRank: 1,
          toRank: 1,
          details: [
            {
              resourceType: "jewel",
              resourceId: null,
              resourceQuantity: 3000,
              resourceLevel: null,
              resourceRarity: null,
              resourceName: null,
              resourceAssetbundleName: null
            }
          ]
        }
      ]),
      cheerfulCarnival: Promise.resolve({
        theme: "Which photo?",
        midtermAnnounce1At: 1_706_961_599_000,
        midtermAnnounce2At: 1_707_220_799_000,
        teams: [
          { id: 1, teamName: "Team Red", assetbundleName: "team_1" },
          { id: 2, teamName: "Team Blue", assetbundleName: "team_2" }
        ]
      }),
      worldBloomChapters: Promise.resolve(null)
    } as unknown as PageData
  });

describe("classic event detail", () => {
  it("renders the classic info rows, image tabs, BGM player and time points", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Take the Best Shot" })
    ).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "Event images" });
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((tab) => tab.textContent?.trim())
    ).toEqual(["Banner & logo", "Background", "Character"]);
    expect(screen.getByAltText("Logo").getAttribute("src")).toContain(
      "event_bestshot_2024/logo/logo"
    );
    const bgm = screen.getByRole("region", { name: "Event BGM" });
    expect(bgm.querySelector("audio")?.getAttribute("src")).toContain("event_bestshot_2024_top");
    expect(within(bgm).getByRole("button", { name: "Download" })).toBeTruthy();
    expect(screen.getByText("Event Starts At")).toBeTruthy();
    expect(screen.getByText("Event Entry Available Until")).toBeTruthy();
    expect(screen.getByText("Reward Distribution From")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cheerful Carnival" })).toBeTruthy();
    expect(await screen.findByText("Which photo?")).toBeTruthy();
    expect(screen.getByText("Team Red")).toBeTruthy();
    expect(screen.getByText("First Midterm Report")).toBeTruthy();
  });

  it("opens the story readers in the same window with a full load", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Take the Best Shot" });
    const links = screen
      .getAllByRole("link")
      .filter((link) => (link.getAttribute("href") ?? "").startsWith("https://site.test/"));
    expect(links.map((link) => new URL(link.getAttribute("href")!).pathname)).toEqual(
      expect.arrayContaining([
        "/story-reader/jp/event/120-1",
        "/live2d/story-reader/jp/event/120-1"
      ])
    );
    for (const link of links) {
      expect(link.getAttribute("target")).toBeNull();
      expect(link.hasAttribute("data-sveltekit-reload")).toBe(true);
    }
  });

  it("shows the boost bonuses, event cards and ranking rewards", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Take the Best Shot" });

    expect(screen.getByAltText("mysterious")).toBeTruthy();
    // The attribute bonus and the character bonus are both +25% here.
    expect(screen.getAllByText("+25%").length).toBe(2);
    const cards = screen.getByRole("list", { name: "Event Cards" });
    expect(within(cards).getByRole("link").getAttribute("href")).toBe("/classic/card/jp/861");
    expect(await screen.findByText("From: 1")).toBeTruthy();
    expect(screen.getByText("To: 1")).toBeTruthy();
  });

  it("opens the boost cards on the event attribute and four-star cards", async () => {
    renderPage();
    const show = await screen.findByRole("button", { name: "Show" });
    await fireEvent.click(show);
    const dialog = await screen.findByRole("dialog", { name: "Boost Cards" });
    await waitFor(() => expect(within(dialog).getAllByRole("link").length).toBe(1));
    const link = within(dialog).getByRole("link");
    expect(link.getAttribute("href")).toBe("/classic/card/jp/861");
    expect(within(dialog).getByText("+80~95%")).toBeTruthy();
  });

  it("asks for the boost cards the spoiler setting shows", async () => {
    renderPage();
    await waitFor(() =>
      expect(vi.mocked(fetch)).toHaveBeenCalledWith("/classic/event/jp/120/boost-cards")
    );
    cleanup();
    vi.mocked(fetch).mockClear();
    settings.contentDisplay.showSpoilerContent = true;
    renderPage();
    await waitFor(() =>
      expect(vi.mocked(fetch)).toHaveBeenCalledWith(
        "/classic/event/jp/120/boost-cards?spoiler=true"
      )
    );
  });

  it("shows the missing, elsewhere and failed states", async () => {
    renderPage({ event: null, relatedData: null, debugEventJson: null, error: null });
    expect(await screen.findByText("Event 120 does not exist in this region.")).toBeTruthy();
    cleanup();
    renderPage({ event: null, relatedData: null, debugEventJson: null, error: null }, ["jp", "en"]);
    expect(await screen.findByRole("link", { name: "EN" })).toBeTruthy();
    cleanup();
    renderPage({
      event: null,
      relatedData: null,
      debugEventJson: null,
      error: "failedToLoadEventData"
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
