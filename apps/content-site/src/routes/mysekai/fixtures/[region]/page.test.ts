import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  MysekaiFixture,
  MysekaiFixtureFilters,
  MysekaiFixtureListQuery
} from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

const { goto, refreshAll } = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {})
}));
vi.mock("$app/navigation", () => ({
  goto,
  refreshAll,
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import FixturesPage from "./+page.svelte";

type PageData = ComponentProps<typeof FixturesPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  imageUnavailable: "Image unavailable",
  "navigation.mysekaiFixtures": "Furniture",
  "mysekai.characterAll": "All characters",
  "shared.game.character": "Character",
  "mysekai.empty": "Nothing matches.",
  "mysekai.error": "This list could not be loaded.",
  "mysekai.fixture.count": "{count} furniture items",
  "mysekai.fixture.search": "Search furniture",
  "mysekai.genre": "Genre",
  "mysekai.genreAll": "All genres",
  "mysekai.loading": "Loading...",
  "mysekai.results": "Results",
  "shared.action.tryAgain": "Try again",
  "mysekai.searchAction": "Search",
  "mysekai.series": "Series",
  "mysekai.seriesAll": "All series",
  "mysekai.sortAscending": "Ascending",
  "mysekai.sortDescending": "Descending",
  "mysekai.sortOrder": "ID order",
  "mysekai.subGenre": "Sub-genre",
  "mysekai.subGenreAll": "All sub-genres",
  "shared.game.unit": "Unit",
  "mysekai.unitAll": "All units"
};

const filters: MysekaiFixtureFilters = {
  mainGenres: [
    { id: 1, name: "Furniture", subGenres: [{ id: 10, name: "Chairs" }] },
    { id: 2, name: "Plants", subGenres: [] }
  ],
  tags: [
    { id: 100, mysekaiFixtureTagType: "series", name: "Shooting Star" },
    { id: 200, mysekaiFixtureTagType: "unit", name: "Leo/need" },
    { id: 301, mysekaiFixtureTagType: "game_character", name: "Ichika Hoshino", externalId: 1 },
    { id: 321, mysekaiFixtureTagType: "game_character", name: "Hatsune Miku", externalId: 21 }
  ]
};

const fixtures: MysekaiFixture[] = [
  {
    id: 1,
    name: "Shooting Star Chair",
    assetbundleName: "chair_01",
    mysekaiFixtureMainGenreId: 1,
    mysekaiFixtureSubGenreId: 10,
    tagIds: []
  }
];

const defaultQuery: MysekaiFixtureListQuery = {
  name: "",
  mainGenreId: null,
  subGenreId: null,
  seriesTagId: null,
  unitTagId: null,
  characterTagId: null,
  sortOrder: "asc"
};

const renderPage = (
  query: Partial<MysekaiFixtureListQuery> = {},
  {
    total = 3420,
    filterData = Promise.resolve(filters)
  }: { total?: number | null; filterData?: Promise<MysekaiFixtureFilters | null> } = {}
) =>
  render(FixturesPage, {
    data: {
      region: "jp",
      query: { ...defaultQuery, ...query },
      catalogue: Promise.resolve({
        items: fixtures,
        pagination: { page: 1, pageSize: 48, total, hasNext: false }
      }),
      filters: filterData,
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

describe("MySekai furniture page", () => {
  it("names the page, counts the furniture, and shows each item's genre", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Furniture" })).toBeTruthy();
    expect(await screen.findByText("3,420 furniture items")).toBeTruthy();
    const tile = await screen.findByRole("link", { name: /Shooting Star Chair/ });
    expect(tile.getAttribute("href")).toBe("/mysekai/fixture/jp/1");
    expect(await within(tile).findByText("Chairs")).toBeTruthy();
  });

  it("leaves the count out when the API gives no total", async () => {
    renderPage({}, { total: null });

    await screen.findByRole("link", { name: /Shooting Star Chair/ });
    expect(screen.queryByText(/furniture items$/)).toBeNull();
  });

  it("names each filter select and clears the sub-genre with a new genre", async () => {
    renderPage({ mainGenreId: 1, subGenreId: 10 });
    const genre = (await screen.findByRole("combobox", { name: "Genre" })) as HTMLSelectElement;
    await screen.findByRole("option", { name: "Plants" });
    expect(genre.options[0]?.textContent).toBe("All genres");
    expect(
      (screen.getByRole("combobox", { name: "Sub-genre" }) as HTMLSelectElement).options[0]
        ?.textContent
    ).toBe("All sub-genres");
    expect(screen.getByRole("combobox", { name: "Series" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Unit" })).toBeTruthy();

    await fireEvent.change(genre, { target: { value: "2" } });
    expect(goto).toHaveBeenLastCalledWith("/mysekai/fixtures/jp?main_genre_id=2", {
      reset: false
    });

    await fireEvent.click(screen.getByRole("button", { name: "ID order: Descending" }));
    expect(goto).toHaveBeenLastCalledWith(
      "/mysekai/fixtures/jp?main_genre_id=1&sub_genre_id=10&sort_order=desc",
      { reset: false }
    );
  });

  it("filters by character tag from the chip row", async () => {
    renderPage({ characterTagId: 321 });
    const row = await screen.findByRole("region", { name: "Character" });
    expect(
      within(row).getByRole("button", { name: "Hatsune Miku" }).getAttribute("aria-pressed")
    ).toBe("true");

    await fireEvent.click(within(row).getByRole("button", { name: "Ichika Hoshino" }));
    expect(goto).toHaveBeenLastCalledWith("/mysekai/fixtures/jp?character=301", {
      reset: false
    });

    await fireEvent.click(within(row).getByRole("button", { name: "All characters" }));
    expect(goto).toHaveBeenLastCalledWith("/mysekai/fixtures/jp", { reset: false });
  });

  it("leaves the character row out without character tags", async () => {
    renderPage({}, { filterData: Promise.resolve(null) });

    await screen.findByRole("link", { name: /Shooting Star Chair/ });
    expect(screen.queryByRole("region", { name: "Character" })).toBeNull();
    expect((screen.getByRole("combobox", { name: "Genre" }) as HTMLSelectElement).disabled).toBe(
      true
    );
  });

  it("holds the character row's place while the filters load", async () => {
    let resolveFilters: (value: MysekaiFixtureFilters) => void = () => {};
    renderPage(
      {},
      {
        filterData: new Promise<MysekaiFixtureFilters>((resolve) => {
          resolveFilters = resolve;
        })
      }
    );

    const row = screen.getByRole("region", { name: "Character" });
    expect(within(row).getByRole("status").textContent).toBe("Loading...");
    expect(within(row).queryByRole("button")).toBeNull();

    resolveFilters(filters);
    expect(
      await within(screen.getByRole("region", { name: "Character" })).findByRole("button", {
        name: "Hatsune Miku"
      })
    ).toBeTruthy();
  });

  it("hides the character row once loaded filters have no character tags", async () => {
    renderPage({}, { filterData: Promise.resolve({ ...filters, tags: filters.tags.slice(0, 2) }) });

    await screen.findByRole("option", { name: "Shooting Star" });
    expect(screen.queryByRole("region", { name: "Character" })).toBeNull();
  });
});
