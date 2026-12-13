import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MissionCharacterOption } from "#lib/domain/mission.js";
import type { StampItem, StampListQuery } from "#lib/domain/stamp.js";
import "#lib/icons/mdi.js";

const { goto, refreshAll } = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}));
vi.mock("$app/navigation", () => ({ goto, refreshAll }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import StampsPage from "./+page.svelte";

type PageData = ComponentProps<typeof StampsPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  imageUnavailable: "Image unavailable",
  "navigation.stamps": "Stamps",
  "stamp.all": "All",
  "stamp.category": "Category",
  "stamp.category.character": "Character",
  "stamp.category.bond": "Bond",
  "stamp.category.text": "Text",
  "stamp.category.other": "Other",
  "stamp.characterAll": "All characters",
  "shared.game.character": "Character",
  "stamp.count": "{count} stamps",
  "stamp.empty": "No stamps match.",
  "stamp.error": "Stamps could not be loaded.",
  "stamp.loading": "Loading stamps...",
  "shared.action.tryAgain": "Try again",
  "stamp.results": "Results",
  "stamp.search": "Search stamps",
  "stamp.searchAction": "Search",
  "stamp.secondCharacter": "Second character",
  "stamp.secondCharacterTitle": "Second character",
  "stamp.sortOrder": "ID order",
  "stamp.sortAscending": "Ascending",
  "stamp.sortDescending": "Descending",
  "stamp.source": "Source",
  "stamp.sourceAll": "All sources",
  "stamp.source.shop": "Stamp shop",
  "stamp.source.live": "Virtual live",
  "stamp.source.rank": "Character rank",
  "stamp.source.exchange": "Exchange",
  "stamp.source.crystal": "Crystal shop",
  "stamp.source.other": "Other"
};

const characters: MissionCharacterOption[] = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
];

const stamp = (id: number, name: string): StampItem => ({
  id,
  name,
  characterIds: [],
  category: "character",
  stampType: "normal",
  assetbundleName: `stamp${String(id).padStart(4, "0")}`
});

const defaultQuery: StampListQuery = {
  name: "",
  category: null,
  source: null,
  characterId: null,
  secondCharacterId: null,
  sortOrder: "asc",
  spoiler: false
};

const defaultItems = [stamp(1, "[スタンプ]一歌：Hello!"), stamp(2, "[テキストスタンプ]Thanks!")];

const renderPage = (
  query: Partial<StampListQuery> = {},
  total: number | null = 1284,
  {
    items = defaultItems,
    characterList = Promise.resolve(characters)
  }: {
    items?: StampItem[];
    characterList?: Promise<MissionCharacterOption[] | null>;
  } = {}
) =>
  render(StampsPage, {
    data: {
      region: "jp",
      query: { ...defaultQuery, ...query },
      catalogue: Promise.resolve({
        items,
        pagination: { page: 1, pageSize: 48, total, hasNext: false }
      }),
      characters: characterList,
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

describe("Stamps page", () => {
  it("names the page, counts the stamps, and shows each stamp's text", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Stamps" })).toBeTruthy();
    expect(await screen.findByText("1,284 stamps")).toBeTruthy();
    const results = screen.getByRole("tabpanel");
    expect((await within(results).findByRole("button", { name: "Hello!" })).textContent).toContain(
      "Hello!"
    );
    expect(within(results).getByRole("button", { name: "Thanks!" })).toBeTruthy();
  });

  it("leaves the count out when the API gives no total", async () => {
    renderPage({}, null);

    await screen.findByRole("button", { name: "Hello!" });
    expect(screen.queryByText(/stamps$/)).toBeNull();
  });

  it("switches categories from the tabs, by pointer and by arrow key", async () => {
    renderPage();
    const tablist = screen.getByRole("tablist", { name: "Category" });
    const all = within(tablist).getByRole("tab", { name: "All" });
    expect(
      within(tablist)
        .getAllByRole("tab")
        .map((tab) => tab.textContent?.trim())
    ).toEqual(["All", "Character", "Bond", "Text", "Other"]);
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(all.tabIndex).toBe(0);

    await fireEvent.click(within(tablist).getByRole("tab", { name: "Bond" }));
    expect(goto).toHaveBeenLastCalledWith("/stamps/jp?category=bond", { reset: false });

    await fireEvent.keyDown(all, { key: "ArrowRight" });
    expect(goto).toHaveBeenLastCalledWith("/stamps/jp?category=character", { reset: false });
    expect(document.activeElement).toBe(within(tablist).getByRole("tab", { name: "Character" }));
  });

  it("marks the chosen category and labels the results with it", async () => {
    renderPage({ category: "text" });

    const text = screen.getByRole("tab", { name: "Text" });
    expect(text.getAttribute("aria-selected")).toBe("true");
    expect((await screen.findByRole("tabpanel")).getAttribute("aria-labelledby")).toBe(text.id);

    await fireEvent.keyDown(text, { key: "Home" });
    expect(goto).toHaveBeenLastCalledWith("/stamps/jp", { reset: false });
  });

  it("filters by source from the select", async () => {
    renderPage();
    const source = screen.getByRole("combobox", { name: "Source" });
    expect((source as HTMLSelectElement).value).toBe("");

    await fireEvent.change(source, { target: { value: "shop" } });
    expect(goto).toHaveBeenLastCalledWith("/stamps/jp?source=shop", { reset: false });
  });

  it("filters by character from the chip row", async () => {
    renderPage();
    const all = await screen.findByRole("button", { name: "All characters" });
    expect(all.getAttribute("aria-pressed")).toBe("true");

    await fireEvent.click(screen.getByRole("button", { name: "Hatsune Miku" }));
    expect(goto).toHaveBeenLastCalledWith("/stamps/jp?character=21", { reset: false });
  });

  it("clears both characters from the All chip and shows the second row once chosen", async () => {
    renderPage({ characterId: 1, secondCharacterId: 21 });

    const second = await screen.findByRole("region", { name: "Second character" });
    expect(
      within(second).getByRole("button", { name: "Hatsune Miku" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(within(second).queryByRole("button", { name: "Ichika Hoshino" })).toBeNull();

    await fireEvent.click(screen.getByRole("button", { name: "All characters" }));
    await waitFor(() => expect(goto).toHaveBeenLastCalledWith("/stamps/jp", { reset: false }));
  });

  it("keeps the loading and empty states inside the category tabpanel", async () => {
    renderPage({ category: "bond" }, 0, { items: [] });

    const panel = screen.getByRole("tabpanel");
    expect(panel.id).toBe("stamp-results");
    expect(panel.getAttribute("aria-labelledby")).toBe(
      screen.getByRole("tab", { name: "Bond" }).id
    );
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.getAttribute("aria-controls")).toBe("stamp-results");
    }
    expect(await within(panel).findByText("No stamps match.")).toBeTruthy();
  });

  it("shows the character list's loading and error state once with both rows open", async () => {
    renderPage({ characterId: 1, secondCharacterId: 21 }, 1284, {
      characterList: Promise.resolve(null)
    });

    expect(await screen.findAllByRole("alert")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(screen.queryByRole("region", { name: "Second character" })).toBeNull();
  });
});
