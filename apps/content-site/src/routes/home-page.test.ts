import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import type { I18nMessages } from "@platform/i18n-runtime";
import { createRawSnippet, tick, type Snippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { PREFERRED_REGION_STORAGE_KEY } from "#lib/i18n/region.js";
import { SHARED_PREFERRED_REGION_COOKIE_NAME as PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import type { GameNewsItem } from "#lib/server/game-news.js";
import type { HomeRegionData } from "#lib/server/home-page-data.js";
import HomePage from "./+page.svelte";
import type { PageData } from "./$types";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test"
}));

vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

const siteUpdateNotice = vi.hoisted(() => ({ current: null as Snippet | null }));
vi.mock("#lib/home-site-update-notice.js", () => ({
  getHomeSiteUpdateNotice: () => () => siteUpdateNotice.current
}));

const messages: I18nMessages = {
  idLabel: "#",
  "cardRarity.rarity_3": "3 stars",
  pure: "Pure",
  "latestData.loadingEvents": "Loading events...",
  "latestData.loadFailed": "Failed to load latest data.",
  "latestData.noData": "No data available.",
  "latestData.permanent": "Permanent",
  "latestData.title": "Latest Data",
  "latestData.viewAll": "View all",
  "latestData.viewAllSection": "View all {section}",
  "homeNews.error": "Failed to load news.",
  "homeNews.empty": "No news available.",
  "homeNews.loading": "Loading news...",
  "homeNews.title": "News",
  noCurrentEventData: "No current event data.",
  "settings.gameContentRegion": "Preferred Content Region"
};

const createRegionData = (region: SupportedRegion): HomeRegionData => ({
  region,
  card: {
    region,
    label: region.toUpperCase(),
    event: null,
    unitProfiles: {},
    error: null,
    noEventMessage: null
  },
  latestData: {
    region,
    cards: [],
    musics: [],
    gachas: []
  },
  news: { status: "empty" }
});

const createPageData = (): PageData =>
  ({
    initialRegion: "jp",
    initialCard: Promise.resolve(createRegionData("jp").card),
    initialLatestData: Promise.resolve(createRegionData("jp").latestData),
    initialNews: Promise.resolve({ status: "empty" }),
    versionsByRegion: {},
    currentEventLoadFailedMessage: "Failed to load current event.",
    i18nMessages: messages,
    uiLocale: "en",
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false,
    dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES
  }) as PageData;

const flushEffects = async (): Promise<void> => {
  await Promise.resolve();
  await tick();
  await Promise.resolve();
  await tick();
};

describe("homepage section links", () => {
  it("uses the shared View all control, named after each section", async () => {
    // Any latest item shows the per-section headers instead of the empty state.
    const latestData = {
      ...createRegionData("jp").latestData,
      musics: [
        {
          id: "1",
          title: "Song",
          assetBundleName: null,
          composer: null,
          publishedAt: null,
          availableRegions: []
        }
      ]
    };
    render(HomePage, {
      data: { ...createPageData(), initialLatestData: Promise.resolve(latestData) } as PageData
    });

    const hrefs = {
      "View all Events": "/events/jp",
      "View all Cards": "/cards/jp",
      "View all Songs": "/musics/jp",
      "View all Gachas": "/gachas/jp",
      "View all News": "/news/jp"
    };
    for (const [name, href] of Object.entries(hrefs)) {
      const link = await screen.findByRole("link", { name });
      expect(link.getAttribute("href")).toBe(href);
      expect(link.textContent?.trim()).toBe("View all");
      expect(link.className).toContain("text-primary");
    }
  });
});

describe("homepage latest songs", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=; path=/; max-age=0`;
    vi.unstubAllGlobals();
  });

  it("loads each jacket from the bucket that holds the song", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    window.localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, "en");
    const song = (id: string, availableRegions: SupportedRegion[]) => ({
      id,
      title: `Song ${id}`,
      assetBundleName: `jacket_s_${id}`,
      composer: null,
      publishedAt: null,
      availableRegions
    });
    const latestData = {
      ...createRegionData("en").latestData,
      musics: [song("1", ["jp", "en"]), song("2", ["en"]), song("3", [])]
    };
    const regionData = { ...createRegionData("en"), latestData };
    render(HomePage, {
      data: {
        ...createPageData(),
        initialRegion: "en",
        preferredRegion: "en",
        initialCard: Promise.resolve(regionData.card),
        initialLatestData: Promise.resolve(latestData)
      } as PageData
    });

    await waitFor(() =>
      expect(document.querySelectorAll("[data-home-music-row] img")).toHaveLength(3)
    );
    const sources = Array.from(document.querySelectorAll("[data-home-music-row] img"), (image) =>
      image.getAttribute("src")
    );
    expect(sources).toEqual([
      "https://assets.example.test/sekai-jp-assets/music/jacket/jacket_s_1/jacket_s_1.webp",
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_2/jacket_s_2.webp",
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_3/jacket_s_3.webp"
    ]);
  });
});

describe("homepage current event stage", () => {
  it("names the section with a hidden heading and links to all events from the stage corner", () => {
    render(HomePage, {
      data: { ...createPageData(), i18nMessages: { ...messages, "navigation.events": "Events" } }
    });

    const section = document.querySelector<HTMLElement>(
      '[data-onboarding-target="home-current-events"]'
    )!;
    const heading = screen.getByRole("heading", { level: 2, name: "Events" });
    expect(heading.className).toContain("sr-only");
    expect(section.getAttribute("aria-labelledby")).toBe(heading.id);

    const link = screen.getByRole("link", { name: "View all Events" });
    expect(section.contains(link)).toBe(true);
    expect(link.className).toContain("min-h-11");
    expect(link.className).toContain("inset-e-2");
    // No visible header row: the link is the section's only element before the stage.
    expect(heading.nextElementSibling).toBe(link);
  });

  it("keeps the no-event message clear of the corner link", async () => {
    render(HomePage, { data: createPageData() });

    const message = await screen.findByText("No current event data.");
    expect(message.className).toContain("pt-14");
    expect(message.className).toContain("sm:px-28");
  });
});

describe("homepage no running event", () => {
  it("shows the no-event message muted, not as an error", async () => {
    const data = createPageData();
    data.initialCard = Promise.resolve({
      ...createRegionData("jp").card,
      noEventMessage: "No event is running right now."
    });
    render(HomePage, { data });

    const message = await screen.findByText("No event is running right now.");
    expect(message.className).toContain("text-(--archive-text-muted)");
    expect(message.className).not.toContain("text-error");
  });
});

describe("homepage latest data", () => {
  it("shows each card's character and a permanent gacha's open end", async () => {
    render(HomePage, {
      data: {
        ...createPageData(),
        initialLatestData: Promise.resolve({
          region: "jp",
          cards: [
            {
              id: "1",
              prefix: "Card prefix",
              characterName: "Hoshino Ichika",
              assetBundleName: null,
              attr: null,
              rarityType: null,
              initialSpecialTrainingStatus: null,
              releaseAt: null
            }
          ],
          musics: [],
          gachas: [
            {
              id: "5",
              name: "Permanent gacha",
              assetBundleName: null,
              startAt: Date.UTC(2020, 8, 30, 12),
              endAt: Date.UTC(2099, 11, 31, 12)
            }
          ]
        })
      } as PageData
    });

    const character = await screen.findByText("Hoshino Ichika");
    expect(character.className).toContain("truncate");
    expect(character.closest("a")?.getAttribute("href")).toBe("/card/jp/1");
    expect(screen.getByText(/– Permanent$/).textContent).toMatch(/^09\/30\/2020 – Permanent$/);
  });

  it("frames each card tile like the in-game large card", async () => {
    render(HomePage, {
      data: {
        ...createPageData(),
        initialLatestData: Promise.resolve({
          region: "jp",
          cards: [
            {
              id: "2",
              prefix: "Framed card",
              characterName: null,
              assetBundleName: "res001_no001",
              attr: "pure",
              rarityType: "rarity_3",
              initialSpecialTrainingStatus: null,
              releaseAt: null
            }
          ],
          musics: [],
          gachas: []
        })
      } as PageData
    });

    const tile = (await screen.findByText("Framed card")).closest("[data-home-card-thumbnail]")!;
    const stage = tile.querySelector("[data-home-card-stage]")!;
    // The frame does not wait for the art.
    expect(stage.querySelector('img[src$="/cardFrame_L_3.png"]')).not.toBeNull();
    expect(
      Array.from(stage.querySelectorAll("image"), (image) =>
        image.getAttribute("href")!.replace(/^.*\//, "")
      )
    ).toEqual([
      "icon_attribute_pure_64.png",
      "rarity_star_normal.png",
      "rarity_star_normal.png",
      "rarity_star_normal.png"
    ]);
    expect(stage.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("link", { name: /Framed card.*3 stars, Pure/ })).toBe(tile);
  });
});

describe("homepage site update notice", () => {
  afterEach(() => {
    siteUpdateNotice.current = null;
  });

  it("renders the layout's notice between the top row and the event stage", () => {
    siteUpdateNotice.current = createRawSnippet(() => ({
      render: () => "<section data-test-notice>Update</section>"
    }));
    render(HomePage, { data: createPageData() });

    const notice = document.querySelector("[data-test-notice]")!;
    const topRow = screen.getByRole("heading", { level: 1 }).parentElement!;
    const stage = document.querySelector('[data-onboarding-target="home-current-events"]')!;
    expect(document.querySelectorAll("[data-test-notice]")).toHaveLength(1);
    expect(topRow.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notice.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders nothing while the layout hides the notice", () => {
    render(HomePage, { data: createPageData() });
    expect(document.querySelector("[data-test-notice]")).toBeNull();
  });
});

describe("homepage region data loading", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("keeps the selected region in error state after a failed request and allows retrying", async () => {
    let rejectFailedRequest: ((reason?: unknown) => void) | undefined;
    const failedRequest = new Promise<Response>((_, reject) => {
      rejectFailedRequest = reject;
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockReturnValueOnce(failedRequest);
    render(HomePage, { data: createPageData() });

    await fireEvent.click(screen.getByRole("button", { name: "EN" }));
    await waitFor(() => expect(screen.getByText("Loading events...")).toBeTruthy());

    rejectFailedRequest?.(new Error("request failed"));
    await expect(failedRequest).rejects.toThrow("request failed");
    await waitFor(() => expect(screen.getByText("Failed to load current event.")).toBeTruthy());
    await flushEffects();

    expect(screen.getByText("Failed to load current event.")).toBeTruthy();
    expect(screen.getByText("Failed to load latest data.")).toBeTruthy();
    expect(screen.getByText("Failed to load news.")).toBeTruthy();
    expect(screen.queryByText("Loading events...")).toBeNull();
    expect(screen.queryByText("Loading news...")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/home/en", expect.any(Object));

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue(createRegionData("en"))
    } as unknown as Response);

    await fireEvent.click(screen.getByRole("button", { name: "JP" }));
    await fireEvent.click(screen.getByRole("button", { name: "EN" }));

    await waitFor(() => expect(screen.getByText("No current event data.")).toBeTruthy());
    expect(screen.queryByText("Failed to load current event.")).toBeNull();
    expect(screen.queryByText("Failed to load latest data.")).toBeNull();
    expect(screen.queryByText("Failed to load news.")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("homepage layout", () => {
  const newsItems = Array.from({ length: 6 }, (_, index) => ({
    id: index + 1,
    region: "jp",
    title: `News ${index + 1}`,
    informationTag: "information",
    startAt: Date.UTC(2026, 0, index + 1),
    target: { kind: "none", reason: "invalid-path" }
  })) as unknown as GameNewsItem[];

  afterEach(() => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=; path=/; max-age=0`;
  });

  it("has one page heading, the quick links, five news rows, and the region's version row", async () => {
    window.localStorage.clear();
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=jp; path=/`;
    render(HomePage, {
      data: {
        ...createPageData(),
        i18nMessages: { ...messages, home: "Home", "directory.title": "Explore the database" },
        initialNews: Promise.resolve({ status: "ready", items: newsItems }),
        versionsByRegion: {
          jp: {
            appVersion: "7.1.1",
            dataVersion: "7.1.0.103",
            assetVersion: null,
            cdnVersion: null
          }
        }
      } as PageData
    });

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.map((heading) => heading.textContent?.trim())).toEqual(["Home"]);

    const regionSwitch = document.querySelector("[data-region-switcher]");
    expect(regionSwitch?.querySelector('[aria-current="true"]')?.textContent?.trim()).toBe("JP");
    // Phones switch the region from the settings menu, so the labelled group hides below md.
    expect(regionSwitch?.closest('[role="group"]')?.classList).toContain("max-md:hidden");

    const quickLinks = screen.getByRole("navigation", { name: "Explore the database" });
    expect([...quickLinks.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      "/characters/jp",
      "/cards/jp",
      "/musics/jp",
      "/events/jp",
      "/gachas/jp",
      "/virtual-lives/jp"
    ]);

    await screen.findByText("News 6");
    expect(screen.getByText("News 6").closest("ul")?.querySelectorAll(":scope > li")).toHaveLength(
      5
    );
    expect(screen.queryByText("News 1")).toBeNull();
    expect(screen.getByText("News 2")).toBeTruthy();

    const currentRow = screen.getByRole("rowheader", { name: "JP" }).closest("tr");
    expect(currentRow?.getAttribute("aria-current")).toBe("true");
    expect(currentRow?.textContent).toContain("7.1.0.103");
    expect(
      screen.getByRole("rowheader", { name: "EN" }).closest("tr")?.hasAttribute("aria-current")
    ).toBe(false);
  });
});
