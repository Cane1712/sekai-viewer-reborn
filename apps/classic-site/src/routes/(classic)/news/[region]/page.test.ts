import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameNewsItem, GameNewsLoadResult } from "#content/lib/server/game-news.js";

const settings = vi.hoisted(() => ({ contentDisplay: { showSpoilerContent: false } }));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => settings
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/news/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import NewsPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  settings.contentDisplay.showSpoilerContent = false;
});

const createItem = (overrides: Partial<GameNewsItem> = {}): GameNewsItem =>
  ({
    id: 1,
    seq: 1,
    displayOrder: null,
    bannerAssetbundleName: null,
    informationType: "normal",
    informationTag: "information",
    browseType: "internal",
    platform: "all",
    title: "News",
    path: "information/index.html",
    startAt: Date.UTC(2024, 0, 1),
    endAt: null,
    region: "jp",
    target: { kind: "internal", url: "https://web.example.test/information/index.html" },
    internalUrl: "https://web.example.test/information/index.html",
    internalUrlKind: "iframe",
    externalUrl: null,
    externalUrlKind: "none",
    ...overrides
  }) as GameNewsItem;

const renderPage = (news: GameNewsLoadResult) =>
  render(NewsPage, {
    data: { region: "jp", news: Promise.resolve(news) } as unknown as PageData
  });

describe("Game News page", () => {
  it("has the classic page header, category tabs and table columns, and no region switch", async () => {
    renderPage({ status: "ready", items: [createItem({ title: "Maintenance notice" })] });

    expect(screen.getByRole("heading", { level: 1, name: "Game News" })).toBeTruthy();
    const tablist = screen.getByRole("tablist", { name: "News categories" });
    expect(
      within(tablist)
        .getAllByRole("tab")
        .map((tab) => tab.textContent?.trim())
    ).toEqual(["Information", "Event", "Gacha", "Music", "Campaign", "Bug", "Related Links"]);
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual(
      ["Action", "Show From", "Title", "Show Until"]
    );
    expect(await screen.findByText("Maintenance notice")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "EN" })).toBeNull();
  });

  it("pages through the rows twenty-five at a time", async () => {
    const items = Array.from({ length: 30 }, (_, index) =>
      createItem({
        id: index + 1,
        title: `News ${index + 1}`,
        startAt: Date.UTC(2024, 0, index + 1)
      })
    );
    renderPage({ status: "ready", items });

    expect(await screen.findByText("1–25 of 30")).toBeTruthy();
    expect(screen.getByText("News 30")).toBeTruthy();
    expect(screen.queryByText("News 5")).toBeNull();

    await fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText("26–30 of 30")).toBeTruthy();
    expect(screen.getByText("News 5")).toBeTruthy();
  });

  it("states unavailable, failed and empty lists in the table", async () => {
    renderPage({ status: "unavailable" });
    expect(await screen.findByText("Game News is not available for this region.")).toBeTruthy();
    cleanup();

    renderPage({ status: "error" });
    expect(await screen.findByText("Game News could not be loaded.")).toBeTruthy();
    cleanup();

    renderPage({ status: "ready", items: [createItem({ informationTag: "bug" })] });
    expect(await screen.findByText("No rows")).toBeTruthy();
  });

  it("opens an internal article in the dialog frame", async () => {
    renderPage({ status: "ready", items: [createItem({ title: "Internal" })] });

    await fireEvent.click(await screen.findByRole("button", { name: "Open: Internal" }));
    await waitFor(() =>
      expect(screen.getByTitle("Internal").getAttribute("src")).toBe(
        "https://web.example.test/information/index.html"
      )
    );
  });
});
