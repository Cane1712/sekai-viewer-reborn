import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComicItem } from "#lib/domain/comic.js";
import "#lib/icons/mdi.js";

const kit = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  url: new URL("http://localhost/comics/jp")
}));
vi.mock("$app/navigation", () => ({ goto: kit.goto, refreshAll: kit.refreshAll }));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {},
    shallow: null
  }
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import ComicsPage from "./+page.svelte";

type PageData = ComponentProps<typeof ComicsPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  kit.url = new URL("http://localhost/comics/jp");
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  imageUnavailable: "Image unavailable",
  "navigation.comics": "Comics",
  "comic.count": "{count, plural, one {# comic} other {# comics}}",
  "comic.empty": "No comics match.",
  "comic.error": "Comics could not be loaded.",
  "comic.loading": "Loading comics...",
  "comic.results": "Results",
  "shared.action.tryAgain": "Try again",
  "comic.search": "Search comics",
  "comic.searchAction": "Search",
  "comic.sortOrder": "Episode order",
  "comic.sortAscending": "Ascending",
  "comic.sortDescending": "Descending"
};

const comics: ComicItem[] = [
  { id: 1041, title: "Strengths", assetbundleName: "comic_0041" },
  { id: 1042, title: "Cool and Gal", assetbundleName: "comic_0042" },
  { id: 1043, title: "Lunch Together", assetbundleName: "comic_0043" }
];

const renderPage = (search = "", list: Promise<ComicItem[] | null> = Promise.resolve(comics)) => {
  kit.url = new URL(`http://localhost/comics/jp${search}`);
  return render(ComicsPage, {
    data: {
      region: "jp",
      comics: list,
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  });
};

const tileTitles = (): string[] =>
  within(screen.getByRole("region", { name: "Results" }))
    .getAllByRole("button")
    .map((button) => button.querySelector("span.font-semibold")?.textContent?.trim() ?? "");

describe("Comics page", () => {
  it("names the page, counts the comics, and shows each comic's episode number", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Comics" })).toBeTruthy();
    expect(await screen.findByText("3 comics")).toBeTruthy();
    const tile = screen.getByRole("button", { name: /Lunch Together/ });
    expect(within(tile).getByText("#43")).toBeTruthy();
    expect(within(tile).queryByText("#1043")).toBeNull();
    expect(tileTitles()).toEqual(["Strengths", "Cool and Gal", "Lunch Together"]);
  });

  it("counts only the comics that match the search", async () => {
    renderPage("?name=lunch");

    expect(await screen.findByText("1 comic")).toBeTruthy();
    expect(tileTitles()).toEqual(["Lunch Together"]);
  });

  it("leaves the count out while loading and on error", async () => {
    renderPage("", new Promise<ComicItem[] | null>(() => {}));

    expect(screen.getByRole("status").textContent).toBe("Loading comics...");
    expect(screen.queryByText(/comics$/)).toBeNull();

    cleanup();
    renderPage("", Promise.resolve(null));

    expect(await screen.findByText("Comics could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/comics$/)).toBeNull();
  });

  it("lists the newest episode first from the URL and toggles the order", async () => {
    renderPage("?name=n&sort_order=desc");
    await screen.findByText("3 comics");

    expect(tileTitles()).toEqual(["Lunch Together", "Cool and Gal", "Strengths"]);
    await fireEvent.click(screen.getByRole("button", { name: "Episode order: Ascending" }));
    expect(kit.goto).toHaveBeenLastCalledWith("/comics/jp?name=n", { reset: false });
  });

  it("keeps the order when searching and switching regions", async () => {
    renderPage();
    await screen.findByText("3 comics");

    await fireEvent.click(screen.getByRole("button", { name: "Episode order: Descending" }));
    expect(kit.goto).toHaveBeenLastCalledWith("/comics/jp?sort_order=desc", { reset: false });

    cleanup();
    renderPage("?sort_order=desc");
    await screen.findByText("3 comics");
    const search = screen.getByRole("searchbox", { name: "Search comics" });
    await fireEvent.input(search, { target: { value: "lunch" } });
    await fireEvent.submit(search.closest("form")!);
    expect(kit.goto).toHaveBeenLastCalledWith("/comics/jp?name=lunch&sort_order=desc", {
      reset: false
    });
    expect(screen.getByRole("link", { name: "EN" }).getAttribute("href")).toBe(
      "/comics/en?sort_order=desc"
    );
  });
});
