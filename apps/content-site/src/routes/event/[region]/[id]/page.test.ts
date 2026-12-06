import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import type { EventDetail, EventHonorBonus, EventRelatedData } from "#lib/domain/event-detail.js";
import eventMessages from "../../../../../../../packages/i18n-source/content-site/event.json";
import EventPage from "./+page.svelte";
import type { PageData } from "./$types";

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
  honorBonusesLoadFailed = false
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
    eventUnavailableInCurrentRegionMessage: "Event unavailable in this region.",
    failedToLoadEventDataMessage: "Failed to load event.",
    eventId: "1",
    seo: null,
    eventPayload: Promise.resolve({ event, relatedData, error: null, debugEventJson: null }),
    availableRegions: Promise.resolve(["jp"]),
    unitProfiles: Promise.resolve({}),
    i18nMessages: eventMessages,
    uiLocale: "en",
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false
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
      eventMessages.eventRankingRewardsTitle,
      eventMessages["eventTab.images"]
    ]);
    expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("tabindex"))).toEqual([
      "0",
      "-1",
      "-1",
      "-1",
      "-1"
    ]);
    for (const name of ["overview", "cards", "musics", "rewards", "images"]) {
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
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.images"]);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowRight" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.overview"]);

    await fireEvent.keyDown(selectedTab()!, { key: "ArrowLeft" });
    expect(selectedTab()?.textContent?.trim()).toBe(eventMessages["eventTab.images"]);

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
