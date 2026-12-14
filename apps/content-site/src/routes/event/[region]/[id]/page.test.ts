import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { goto } from "$app/navigation";
import type {
  EventDetail,
  EventHonorBonus,
  EventMusic,
  EventRelatedData
} from "#lib/domain/event-detail.js";
import commonMessages from "../../../../../../../packages/i18n-source/content-site/common.json";
import eventMessages from "../../../../../../../packages/i18n-source/content-site/event.json";
import { page } from "#lib/test/reactive-app-state.svelte.js";
import EventPage from "./+page.svelte";
import type { PageData } from "./$types";

vi.mock("$app/state", () => import("#lib/test/reactive-app-state.svelte.js"));
vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}) }));

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_SEKAI_I18N_BASE_URL: "",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "",
  PUBLIC_TOOLS_SITE_BASE_URL: ""
}));

const event: EventDetail = {
  id: "1",
  title: "Test event",
  unit: null,
  unitName: null,
  eventType: null,
  eventPointIcon: null,
  bgmAssetbundleName: null,
  startAt: null,
  endAt: null,
  assetBundleName: null,
  bannerGameCharacter: null,
  virtualLive: null
};

const enrichedBonus: EventHonorBonus = {
  honorId: 42,
  bonusRate: 25,
  honor: {
    id: 42,
    name: "Test honor",
    assetBundleName: null,
    group: { name: "Test honor group", honorType: null, backgroundAssetBundleName: null }
  }
};

const createPageData = (
  honorBonuses: EventHonorBonus[],
  honorBonusesLoadFailed = false,
  eventOverrides: Partial<EventDetail> = {}
): PageData => {
  const relatedData: EventRelatedData = {
    honorBonusesLoadFailed,
    bonuses: {
      honorBonuses,
      honorBonusCount: honorBonuses.length,
      deckBonuses: [],
      rarityBonusRates: [],
      cardBonusLimits: [],
      mySekaiFixtureBonusLimitCount: 0
    },
    cards: [],
    musics: [],
    rewardRanges: [],
    rewardRangesHasMore: false
  };

  return {
    region: "jp",
    regionLabel: "JP",
    eventId: "1",
    seo: null,
    eventPayload: Promise.resolve({
      event: { ...event, ...eventOverrides },
      relatedData,
      error: null,
      debugEventJson: null
    }),
    availableRegions: Promise.resolve(["jp"]),
    unitProfiles: Promise.resolve({}),
    i18nMessages: { ...commonMessages, ...eventMessages },
    uiLocale: "en",
    siteVersion: "test"
  };
};

describe("event page honor bonuses", () => {
  it("keeps enriched honor names, groups, and bonus rates", async () => {
    render(EventPage, {
      data: createPageData([enrichedBonus]),
      params: { region: "jp", id: "1" },
      form: null
    });

    const section = await screen.findByRole("region", {
      name: eventMessages.eventHonorBonusesTitle
    });
    expect(within(section).getByText("Test honor")).toBeTruthy();
    expect(within(section).getByText("Test honor group")).toBeTruthy();
    expect(within(section).getByText("25%")).toBeTruthy();
    expect(within(section).queryByRole("status")).toBeNull();
  });

  it("keeps the heading and localized status when enrichment fails without showing stubs", async () => {
    render(EventPage, {
      data: createPageData([{ honorId: 42, bonusRate: 25, honor: null }], true),
      params: { region: "jp", id: "1" },
      form: null
    });

    const section = await screen.findByRole("region", {
      name: eventMessages.eventHonorBonusesTitle
    });
    expect(within(section).getByRole("heading", { level: 2 })).toBeTruthy();
    expect(within(section).getByRole("status").textContent).toContain(
      eventMessages.eventHonorBonusesUnavailable
    );
    expect(within(section).queryByText("25%")).toBeNull();
    expect(within(section).queryByText(eventMessages.eventHonorBonusHonorLabel)).toBeNull();
    expect(within(section).queryByRole("img")).toBeNull();
    expect(
      screen.getByRole("heading", { name: eventMessages.eventBonusCharacterLabel })
    ).toBeTruthy();
  });

  it("does not show the honor section or failure feedback for an event with no bonuses", async () => {
    render(EventPage, {
      data: createPageData([]),
      params: { region: "jp", id: "1" },
      form: null
    });

    await screen.findByRole("heading", { name: eventMessages.eventBonusCharacterLabel });
    expect(screen.queryByRole("region", { name: eventMessages.eventHonorBonusesTitle })).toBeNull();
    expect(screen.queryByText(eventMessages.eventHonorBonusesUnavailable)).toBeNull();
  });
});

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent?.trim());
const selectedTab = () =>
  screen.getAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true");
const panel = (name: string) =>
  document.getElementById(`event-detail-panel-${name}`) as HTMLElement;

const renderTabs = async () => {
  const result = render(EventPage, {
    data: createPageData([]),
    params: { region: "jp", id: "1" },
    form: null
  });
  await screen.findByRole("tablist");
  return result;
};

const eventUrl = "http://localhost/event/jp/1";

beforeEach(() => {
  page.url = new URL(eventUrl);
  page.shallow = null;
  vi.mocked(goto).mockClear();
});

describe("event detail hero and tabs", () => {
  it("names the event in the page heading without a countdown or chip for an undated event", async () => {
    await renderTabs();

    expect(screen.getByRole("heading", { level: 1, name: "Test event" })).toBeTruthy();
    expect(screen.queryByTestId("event-detail-countdown")).toBeNull();
    expect(screen.queryByTestId("event-detail-status")).toBeNull();
  });

  it("starts on Overview with a roving tabindex and focusable, hidden panels", async () => {
    await renderTabs();

    expect(tabNames()).toEqual([
      eventMessages["eventTab.overview"],
      eventMessages.eventFeaturedCardsTitle,
      eventMessages.eventMusicsLabel,
      eventMessages.eventRankingRewardsTitle
    ]);
    expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("tabindex"))).toEqual([
      "0",
      "-1",
      "-1",
      "-1"
    ]);
    for (const name of ["overview", "cards", "musics", "rewards"]) {
      expect(panel(name).getAttribute("role")).toBe("tabpanel");
      expect(panel(name).getAttribute("tabindex")).toBe("0");
      expect(panel(name).hidden).toBe(name !== "overview");
    }
  });

  it("moves with the arrow, Home, and End keys and keeps hidden panels mounted", async () => {
    await renderTabs();
    const [overview] = screen.getAllByRole("tab");

    await fireEvent.keyDown(overview!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventFeaturedCardsTitle);
    expect(document.activeElement).toBe(selectedTab());
    expect(panel("cards").hidden).toBe(false);
    expect(panel("overview").hidden).toBe(true);
    expect(panel("overview").childElementCount).toBeGreaterThan(0);

    await fireEvent.keyDown(selectedTab()!, { key: "End" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventRankingRewardsTitle);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowLeft" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventRankingRewardsTitle);

    await fireEvent.keyDown(selectedTab()!, { key: "Home" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);
    expect(panel("overview").hidden).toBe(false);
  });

  it("returns to Overview for another event", async () => {
    const { rerender } = await renderTabs();
    await fireEvent.click(
      screen.getByRole("tab", { name: eventMessages.eventRankingRewardsTitle })
    );
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventRankingRewardsTitle);

    await rerender({ data: { ...createPageData([]), eventId: "2" } });
    await screen.findByRole("tablist");
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);
  });

  it("opens the tab the URL names, also when Back restores a shallow tab URL", async () => {
    page.url = new URL(`${eventUrl}?tab=cards`);
    const { unmount } = await renderTabs();
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventFeaturedCardsTitle);
    expect(panel("cards").hidden).toBe(false);
    expect(panel("overview").hidden).toBe(true);
    unmount();

    // SvelteKit keeps the address of the last full navigation in page.url after a shallow one.
    page.url = new URL(eventUrl);
    page.shallow = { url: new URL(`${eventUrl}?tab=musics`) };
    await renderTabs();
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventMusicsLabel);
  });

  it("opens Overview for an unknown tab in the URL", async () => {
    page.url = new URL(`${eventUrl}?tab=images`);
    await renderTabs();
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);
  });

  it("writes the chosen tab into the URL in place, without a new history entry", async () => {
    await renderTabs();

    await fireEvent.click(screen.getByRole("tab", { name: eventMessages.eventFeaturedCardsTitle }));
    expect(goto).toHaveBeenLastCalledWith(new URL(`${eventUrl}?tab=cards`), {
      shallow: true,
      replace: true
    });

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventMusicsLabel);
    expect(goto).toHaveBeenLastCalledWith(new URL(`${eventUrl}?tab=musics`), {
      shallow: true,
      replace: true
    });
  });

  it("drops the parameter for Overview and does not rewrite the URL for the open tab", async () => {
    page.url = new URL(`${eventUrl}?tab=rewards`);
    await renderTabs();

    await fireEvent.click(
      screen.getByRole("tab", { name: eventMessages.eventRankingRewardsTitle })
    );
    expect(goto).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole("tab", { name: eventMessages["eventTab.overview"] }));
    expect(goto).toHaveBeenCalledExactlyOnceWith(new URL(eventUrl), {
      shallow: true,
      replace: true
    });
  });

  it("follows the URL when history moves to another tab of the same event", async () => {
    await renderTabs();
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);

    page.url = new URL(`${eventUrl}?tab=rewards`);
    await tick();
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages.eventRankingRewardsTitle);
    expect(panel("rewards").hidden).toBe(false);
    expect(panel("overview").hidden).toBe(true);
    expect(goto).not.toHaveBeenCalled();
  });

  it("keeps the headings that repeat a tab label for assistive technology only", async () => {
    await renderTabs();

    for (const id of [
      "event-featured-cards-title",
      "event-musics-title",
      "event-ranking-rewards-title"
    ]) {
      const heading = document.getElementById(id);
      expect(heading?.tagName).toBe("H2");
      expect(heading?.className).toBe("sr-only");
    }
    expect(document.getElementById("event-bonus-character-title")?.className).not.toContain(
      "sr-only"
    );
  });
});

describe("event detail gallery", () => {
  const originalShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal"
  );

  afterEach(() => {
    if (originalShowModal) {
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
    } else {
      Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    }
    vi.unstubAllGlobals();
  });

  const renderWithArt = async (eventType: string | null = "marathon") => {
    vi.stubGlobal("IntersectionObserver", undefined);
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      })
    });
    render(EventPage, {
      data: createPageData([], false, { assetBundleName: "event_pulse", eventType }),
      params: { region: "jp", id: "1" },
      form: null
    });
    await screen.findByRole("tablist");
  };

  const openGallery = async () => {
    await fireEvent.click(screen.getByRole("button", { name: commonMessages["gallery.button"] }));
    return screen.getByRole("dialog", { name: "Test event" });
  };

  it("opens the event images from the hero instead of an Images tab", async () => {
    await renderWithArt();

    expect(screen.queryByRole("tab", { name: "Images" })).toBeNull();
    const dialog = await openGallery();
    const strip = within(dialog).getByRole("list", { name: commonMessages["gallery.thumbnails"] });
    expect(
      within(strip)
        .getAllByRole("button")
        .map((thumb) => thumb.getAttribute("aria-label"))
    ).toEqual([
      commonMessages["assetTab.banner"],
      eventMessages["eventAssetTabs.title"],
      commonMessages["assetTab.background"],
      eventMessages["eventAssetTabs.characters"]
    ]);
    expect(within(dialog).getByRole("img").getAttribute("src")).toContain(
      "/home/banner/event_pulse/event_pulse.webp"
    );
  });

  it("leaves out the character art for World Link events", async () => {
    await renderWithArt("world_bloom");

    const dialog = await openGallery();
    const strip = within(dialog).getByRole("list", { name: commonMessages["gallery.thumbnails"] });
    expect(within(strip).getAllByRole("button")).toHaveLength(3);
    expect(
      within(strip).queryByRole("button", { name: eventMessages["eventAssetTabs.characters"] })
    ).toBeNull();
  });

  it("has no gallery for an event without artwork", async () => {
    await renderTabs();

    expect(screen.queryByRole("button", { name: commonMessages["gallery.button"] })).toBeNull();
  });

  it("closes the gallery when the region changes", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      })
    });
    const close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value: close
    });
    const data = createPageData([], false, { assetBundleName: "event_pulse" });
    const { rerender } = render(EventPage, { data, params: { region: "jp", id: "1" }, form: null });
    await screen.findByRole("tablist");
    const dialog = await openGallery();
    expect(dialog.hasAttribute("open")).toBe(true);

    await rerender({
      data: { ...data, region: "en" },
      params: { region: "en", id: "1" },
      form: null
    });
    await screen.findByRole("tablist");
    expect(close).toHaveBeenCalled();
    expect(dialog.hasAttribute("open")).toBe(false);
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });
});

describe("event detail song jackets", () => {
  const song = (musicId: string, availableRegions: EventMusic["availableRegions"]): EventMusic => ({
    musicId,
    title: `Song ${musicId}`,
    assetBundleName: `jacket_s_${musicId}`,
    seq: Number(musicId),
    availableRegions
  });

  it("loads JP-shared songs from JP and other songs from the event's region", async () => {
    const pageData = createPageData([]);
    const musics = [song("001", ["jp", "en"]), song("002", ["en", "kr"]), song("003", [])];
    render(EventPage, {
      data: {
        ...pageData,
        region: "en",
        eventPayload: pageData.eventPayload.then((payload) => ({
          ...payload,
          relatedData: payload.relatedData && { ...payload.relatedData, musics }
        }))
      },
      params: { region: "en", id: "1" },
      form: null
    });
    await screen.findByRole("tablist");

    const jacketSrc = (musicId: string) =>
      panel("musics").querySelector(`img[alt^="Song ${musicId} "]`)?.getAttribute("src");
    expect(jacketSrc("001")).toBe(
      "https://assets.example.test/sekai-jp-assets/music/jacket/jacket_s_001/jacket_s_001.webp"
    );
    expect(jacketSrc("002")).toBe(
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_002/jacket_s_002.webp"
    );
    expect(jacketSrc("003")).toBe(
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_003/jacket_s_003.webp"
    );
  });
});
