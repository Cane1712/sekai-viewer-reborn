import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { tick } from "svelte";
import type { I18nMessages } from "@platform/i18n-runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import type { GameNewsItem, GameNewsLoadResult, GameNewsTag } from "#lib/server/game-news.js";

const { refreshAll } = vi.hoisted(() => ({ refreshAll: vi.fn() }));
vi.mock("$app/navigation", () => ({ refreshAll }));

vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

import "#lib/icons/mdi.js";
import NewsPage from "./+page.svelte";
import type { PageData } from "./$types";

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (originalShowModal) {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
  }
});

const messages: I18nMessages = {
  "shared.shell.home": "Home",
  "shared.action.close": "Close",
  "gameNews.title": "Game News",
  "gameNews.tagsLabel": "News categories",
  "gameNews.tags.all": "All",
  "gameNews.tags.information": "Information",
  "gameNews.tags.event": "Event",
  "gameNews.tags.gacha": "Gacha",
  "gameNews.tags.music": "Music",
  "gameNews.tags.campaign": "Campaign",
  "gameNews.tags.bug": "Bug",
  "gameNews.tags.update": "Update",
  "gameNews.showSpoilers": "Show future news",
  "gameNews.unavailableTitle": "Game News is not connected yet",
  "gameNews.unavailableDescription": "News will appear here when the content source is available.",
  "gameNews.error": "Game News could not be loaded.",
  "homeNews.loading": "Loading news...",
  "shared.action.tryAgain": "Try again",
  "gameNews.empty": "No news matches these filters.",
  "gameNews.openInternal": "Open in viewer",
  "gameNews.openExternal": "Open original",
  "shared.shell.opensInNewWindow": "Opens in a new window",
  "gameNews.internalFrameTitle": "Game News content",
  "gameNews.pagination": "Game news pages",
  "gameNews.previous": "Previous",
  "gameNews.next": "Next",
  "gameNews.pageLabel": "Page {page} of {total}",
  "latestData.permanent": "Permanent"
};

const tags = [
  { value: "information", label: "Information" },
  { value: "event", label: "Event" },
  { value: "gacha", label: "Gacha" },
  { value: "music", label: "Music" },
  { value: "campaign", label: "Campaign" },
  { value: "bug", label: "Bug" },
  { value: "update", label: "Update" }
] as const satisfies readonly { value: GameNewsTag; label: string }[];

const createItem = (
  overrides: Partial<
    Pick<GameNewsItem, "id" | "title" | "informationTag" | "startAt" | "endAt" | "target">
  > = {}
): GameNewsItem => {
  const id = overrides.id ?? 1;

  return {
    id,
    seq: id,
    displayOrder: null,
    bannerAssetbundleName: null,
    informationType: "normal",
    informationTag: overrides.informationTag ?? "information",
    browseType: "unsupported",
    platform: "all",
    title: overrides.title ?? `News ${id}`,
    path: "",
    startAt: overrides.startAt ?? Date.now() - 60_000,
    endAt: overrides.endAt ?? null,
    region: "jp",
    target: overrides.target ?? { kind: "none", reason: "unsupported-browse-type" },
    internalUrl: null,
    externalUrl: null,
    internalUrlKind: "none",
    externalUrlKind: "none"
  };
};

const createPageData = (
  news: GameNewsLoadResult | Promise<GameNewsLoadResult>,
  region: "jp" | "en" = "jp"
): PageData =>
  ({
    region,
    news: Promise.resolve(news),
    i18nMessages: messages,
    uiLocale: "en",
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false,
    dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES
  }) as PageData;

// Microtask-based, so it also works under fake timers.
const waitForNews = async (): Promise<void> => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (document.querySelector("[aria-busy='true']") === null) return;
    await tick();
  }
  throw new Error("The news list stayed in its loading state.");
};

const renderPage = async (news: GameNewsLoadResult | Promise<GameNewsLoadResult>) => {
  const view = render(NewsPage, {
    data: createPageData(news),
    params: { region: "jp" },
    form: null
  });
  await waitForNews();
  return view;
};

const getShownTitles = (): string[] =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("listitem")
    .map((row) => row.querySelector("[data-news-title]")?.textContent ?? "");

describe("Game News page behavior", () => {
  it("opens on All and applies each of the seven in-game tag filters", async () => {
    const items = tags.map(({ value, label }, index) =>
      createItem({
        id: index + 1,
        title: `${label} news`,
        informationTag: value,
        startAt: Date.now() - (tags.length - index) * 1_000
      })
    );
    await renderPage({ status: "ready", items });

    const tablist = screen.getByRole("tablist", { name: "News categories" });
    expect(
      within(tablist)
        .getAllByRole("tab")
        .map((tab) => tab.textContent)
    ).toEqual(["All", ...tags.map(({ label }) => label)]);
    expect(screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected")).toBe("true");
    expect(getShownTitles()).toEqual(tags.map(({ label }) => `${label} news`).reverse());

    for (const { value, label } of tags) {
      const tab = screen.getByRole("tab", { name: label });
      await fireEvent.click(tab);

      expect(tab.getAttribute("aria-selected")).toBe("true");
      expect(getShownTitles()).toEqual([`${label} news`]);
      expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(
        `game-news-tab-${value}`
      );
    }
  });

  it("moves between tabs with the arrow, Home, and End keys", async () => {
    await renderPage({ status: "ready", items: [createItem()] });
    const all = screen.getByRole("tab", { name: "All" });
    expect(all.tabIndex).toBe(0);
    expect(screen.getByRole("tab", { name: "Information" }).tabIndex).toBe(-1);

    await fireEvent.keyDown(all, { key: "ArrowRight" });
    const information = screen.getByRole("tab", { name: "Information" });
    expect(information.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(information);

    await fireEvent.keyDown(information, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Update" }));

    await fireEvent.keyDown(screen.getByRole("tab", { name: "Update" }), { key: "Home" });
    expect(document.activeElement).toBe(all);
    expect(all.getAttribute("aria-selected")).toBe("true");
  });

  it("shows the tag and short period of each row", async () => {
    // Local-time dates, so the expected month/day strings hold in every time zone.
    const now = new Date(2026, 11, 6, 12).getTime();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    await renderPage({
      status: "ready",
      items: [
        createItem({
          id: 1,
          title: "Ranged news",
          informationTag: "bug",
          startAt: new Date(2026, 10, 30, 12).getTime(),
          endAt: new Date(2026, 11, 10, 12).getTime()
        }),
        createItem({ id: 2, title: "Open news", startAt: new Date(2026, 10, 1, 12).getTime() })
      ]
    });

    const [ranged, open] = within(screen.getByRole("tabpanel")).getAllByRole("listitem");
    expect(within(ranged!).getByText("Bug")).toBeTruthy();
    expect(ranged!.textContent?.replace(/\s+/g, " ")).toContain("11/30 – 12/10");
    const [rangeStart, rangeEnd] = ranged!.querySelectorAll("time");
    expect(rangeStart?.textContent).toBe("11/30");
    expect(rangeStart?.getAttribute("datetime")).toBe(
      new Date(new Date(2026, 10, 30, 12).getTime()).toISOString()
    );
    expect(rangeEnd?.textContent).toBe("12/10");
    expect(rangeEnd?.getAttribute("datetime")).toBe(
      new Date(new Date(2026, 11, 10, 12).getTime()).toISOString()
    );
    expect(within(open!).getByText("Information")).toBeTruthy();
    expect(open!.querySelectorAll("time")).toHaveLength(1);
    expect(within(open!).getByText("11/01")).toBeTruthy();
  });

  it("opens internal articles in the reader and links every target in a new tab", async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.showModal = showModal;
    const internalUrl = "https://production-web.sekai.colorfulpalette.org/information/1";
    const externalUrl = "https://news.example.test/2";
    await renderPage({
      status: "ready",
      items: [
        createItem({
          id: 1,
          title: "Internal news",
          target: { kind: "internal", url: internalUrl }
        }),
        createItem({
          id: 2,
          title: "External news",
          startAt: Date.now() - 120_000,
          target: { kind: "external", url: externalUrl }
        })
      ]
    });

    expect(
      screen
        .getByRole("link", { name: "Open original: Internal news (Opens in a new window)" })
        .getAttribute("href")
    ).toBe(internalUrl);
    expect(
      screen
        .getByRole("link", { name: "Open original: External news (Opens in a new window)" })
        .getAttribute("href")
    ).toBe(externalUrl);

    expect(screen.getByRole("button", { name: /Internal news.*Open in viewer$/ })).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: /External news.*Open original \(Opens in a new window\)$/
      })
    ).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: /Internal news/ }));
    await waitFor(() => expect(showModal).toHaveBeenCalledOnce());
    expect(screen.getByTitle("Game News content").getAttribute("src")).toBe(internalUrl);
  });

  it("filters only strictly future items, keeping an item that starts exactly now", async () => {
    const now = Date.parse("2025-05-01T00:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);

    await renderPage({
      status: "ready",
      items: [
        createItem({ id: 1, title: "Past news", startAt: now - 1 }),
        createItem({ id: 2, title: "News starting now", startAt: now }),
        createItem({ id: 3, title: "Future news", startAt: now + 1 })
      ]
    });

    expect(getShownTitles()).toEqual(["News starting now", "Past news"]);
    expect(screen.queryByText("Future news")).toBeNull();

    await fireEvent.click(screen.getByRole("checkbox", { name: "Show future news" }));

    expect(getShownTitles()).toEqual(["Future news", "News starting now", "Past news"]);
  });

  it("sorts by start time descending and paginates locally in groups of ten", async () => {
    const now = Date.now();
    const items = Array.from({ length: 12 }, (_, index) =>
      createItem({
        id: index + 1,
        title: `News ${index + 1}`,
        startAt: now - (12 - index) * 1_000
      })
    );
    await renderPage({ status: "ready", items });

    expect(getShownTitles()).toEqual([
      "News 12",
      "News 11",
      "News 10",
      "News 9",
      "News 8",
      "News 7",
      "News 6",
      "News 5",
      "News 4",
      "News 3"
    ]);
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(getShownTitles()).toEqual(["News 2", "News 1"]);
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(getShownTitles()[0]).toBe("News 12");
  });

  it("resets pagination when the selected tag changes", async () => {
    const informationItems = Array.from({ length: 10 }, (_, index) =>
      createItem({
        id: index + 1,
        title: `Information ${index + 1}`,
        startAt: Date.now() - (10 - index) * 1_000
      })
    );
    await renderPage({
      status: "ready",
      items: [
        ...informationItems,
        createItem({ id: 12, title: "Update news", informationTag: "update" })
      ]
    });

    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();

    await fireEvent.click(screen.getByRole("tab", { name: "Update" }));

    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    expect(getShownTitles()).toEqual(["Update news"]);
  });

  it("resets the current page when hiding spoilers reduces the result count", async () => {
    const now = Date.parse("2025-05-01T00:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const items = Array.from({ length: 11 }, (_, index) =>
      createItem({
        id: index + 1,
        title: index === 10 ? "Future news" : `Past news ${index + 1}`,
        startAt: index === 10 ? now + 1 : now - (10 - index) * 1_000
      })
    );
    await renderPage({ status: "ready", items });

    await fireEvent.click(screen.getByRole("checkbox", { name: "Show future news" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();

    await fireEvent.click(screen.getByRole("checkbox", { name: "Show future news" }));

    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    expect(getShownTitles()).toHaveLength(10);
    expect(screen.queryByText("Future news")).toBeNull();
    expect(screen.queryByText("No news matches these filters.")).toBeNull();
  });

  it("returns to All and the first page when the region changes", async () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      createItem({
        id: index + 1,
        title: `JP news ${index + 1}`,
        startAt: Date.now() - (25 - index) * 1_000
      })
    );
    const { rerender } = await renderPage({ status: "ready", items: many });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 3 of 3")).toBeTruthy();
    await fireEvent.click(screen.getByRole("tab", { name: "Information" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 3")).toBeTruthy();

    await rerender({
      data: createPageData(
        { status: "ready", items: [createItem({ id: 99, title: "EN news" })] },
        "en"
      ),
      params: { region: "en" },
      form: null
    });
    await waitForNews();

    expect(screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected")).toBe("true");
    expect(getShownTitles()).toEqual(["EN news"]);
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
  });

  it("keeps the last page in range when the same region's list shrinks", async () => {
    const many = Array.from({ length: 15 }, (_, index) =>
      createItem({ id: index + 1, title: `News ${index + 1}`, startAt: Date.now() - index })
    );
    const { rerender } = await renderPage({ status: "ready", items: many });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();

    await rerender({
      data: createPageData({ status: "ready", items: many.slice(0, 3) }),
      params: { region: "jp" },
      form: null
    });
    await waitForNews();

    expect(getShownTitles()).toEqual(["News 1", "News 2", "News 3"]);
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    expect(screen.queryByText("No news matches these filters.")).toBeNull();
  });

  it.each([
    [{ status: "unavailable" }, "Game News is not connected yet"],
    [{ status: "error" }, "Game News could not be loaded."],
    [{ status: "empty" }, "No news matches these filters."]
  ] as const)("shows the %s load state", async (news, message) => {
    await renderPage(news);

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Game news pages" })).toBeNull();
  });

  it("shows an empty state when no items match the selected tag", async () => {
    await renderPage({
      status: "ready",
      items: [createItem({ informationTag: "event" })]
    });
    await fireEvent.click(screen.getByRole("tab", { name: "Update" }));

    expect(screen.getByText("No news matches these filters.")).toBeTruthy();
  });

  describe("loading", () => {
    it("shows a geometry-matched skeleton with a status message until the news resolves", async () => {
      let resolveNews: (value: GameNewsLoadResult) => void = () => {};
      const pending = new Promise<GameNewsLoadResult>((resolve) => {
        resolveNews = resolve;
      });
      render(NewsPage, {
        data: createPageData(pending),
        params: { region: "jp" },
        form: null
      });

      // The page shell is there at once; only the list is pending.
      expect(screen.getByRole("heading", { level: 1, name: "Game News" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "All" })).toBeTruthy();
      const status = screen.getByRole("status");
      expect(status.textContent).toBe("Loading news...");
      const skeleton = document.querySelector("[aria-busy='true']");
      expect(skeleton?.getAttribute("aria-hidden")).toBe("true");
      expect(skeleton?.contains(status)).toBe(false);
      expect(skeleton?.querySelectorAll("li")).toHaveLength(10);
      expect(skeleton?.querySelectorAll(".skeleton").length).toBeGreaterThan(10);

      resolveNews({ status: "ready", items: [createItem({ title: "Arrived" })] });
      await waitForNews();

      expect(screen.queryByRole("status")).toBeNull();
      expect(getShownTitles()).toEqual(["Arrived"]);
    });

    it("shows the error state with a retry that refreshes the page data", async () => {
      await renderPage({ status: "error" });

      await fireEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(refreshAll).toHaveBeenCalledTimes(1);
    });
  });
});
