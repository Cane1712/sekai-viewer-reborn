import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import commonMessages from "@platform/i18n-source/content-site/common.json";
import mysekaiMessages from "@platform/i18n-source/content-site/mysekai.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
import type { MysekaiFixtureFilters } from "#content/lib/domain/mysekai.js";
import "#content/lib/icons/mdi.js";
import {
  DEFAULT_CLASSIC_FIXTURE_LIST_QUERY,
  type ClassicFixtureListQuery,
  type MysekaiFixtureListEntry
} from "#classic/mysekai-fixture-query.js";
import TextHarness from "#classic/components/mysekai/TextHarness.test-helper.svelte";
import { getClassicEnglish } from "#classic/i18n/messages.js";

const kit = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  replaceState: vi.fn(),
  url: new URL("http://localhost/classic/mysekai/fixtures/jp")
}));
vi.mock("$app/navigation", () => ({
  goto: kit.goto,
  refreshAll: kit.refreshAll,
  replaceState: kit.replaceState,
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("$app/state", () => ({
  navigating: { type: null, to: null },
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {}
  }
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import FixturesPage from "./+page.svelte";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages = {
  ...sharedMessages,
  ...commonMessages,
  ...mysekaiMessages,
  ...getClassicEnglish(["shared", "common", "mysekai"])
};

const filters: MysekaiFixtureFilters = {
  mainGenres: [
    { id: 1, name: "Hidden", subGenres: [] },
    { id: 2, name: "General", subGenres: [{ id: 10, name: "Tables" }] }
  ],
  tags: [
    { id: 61, mysekaiFixtureTagType: "series", name: "Shooting Star Room" },
    { id: 5, mysekaiFixtureTagType: "unit", name: "Leo/need" }
  ]
};

const characters: MissionCharacterOption[] = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
] as MissionCharacterOption[];

const fixtures = [
  {
    id: 8,
    name: "Shooting Star Chair",
    assetbundleName: "mdl_chair1",
    mysekaiFixtureType: "normal",
    mysekaiFixtureMainGenreId: 2,
    mysekaiFixtureSubGenreId: 10,
    tagIds: [61, 5],
    materialCosts: [
      { materialId: 1, quantity: 3, name: "Wood", iconAssetbundleName: "item_wood_1" }
    ]
  },
  {
    id: 7,
    name: "Shooting Star Table",
    assetbundleName: "mdl_table1",
    mysekaiFixtureType: "normal",
    mysekaiFixtureMainGenreId: 2,
    tagIds: [],
    materialCosts: []
  }
] as MysekaiFixtureListEntry[];

const renderPage = (
  query: Partial<ClassicFixtureListQuery> = {},
  search = "",
  catalogue: Promise<unknown> = Promise.resolve({
    items: fixtures,
    pagination: { page: 1, pageSize: 24, total: 2, hasNext: false }
  })
) => {
  kit.url = new URL(`http://localhost/classic/mysekai/fixtures/jp${search}`);
  return render(TextHarness, {
    props: {
      page: FixturesPage as never,
      messages,
      props: {
        data: {
          region: "jp",
          query: { ...DEFAULT_CLASSIC_FIXTURE_LIST_QUERY, ...query },
          page: 1,
          catalogue,
          filters: Promise.resolve(filters),
          characters: Promise.resolve(characters)
        },
        params: { region: "jp" },
        form: null
      }
    }
  });
};

describe("classic MySekai fixture list page", () => {
  it("renders classic's header, the My Sekai tabs and one grid card per fixture", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "My Sekai" })).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "My Sekai pages" });
    const tabLinks = within(tabs).getAllByRole("tab");
    expect(tabLinks.map((tab) => tab.textContent?.trim())).toEqual([
      "Fixtures",
      "Materials",
      "Photo Frames",
      "Secret Shop",
      "Soundtracks"
    ]);
    expect(tabLinks[1]?.getAttribute("href")).toBe("/classic/mysekai/materials/jp");

    const results = await screen.findByRole("list", { name: "Results" });
    const chair = within(results).getByText("Shooting Star Chair").closest("a");
    expect(chair?.getAttribute("href")).toBe("/classic/mysekai/fixture/jp/8");
    expect(within(chair as HTMLElement).getByText("General")).toBeTruthy();
    expect(within(chair as HTMLElement).getByText("Leo/need")).toBeTruthy();
  });

  it("shows the sub genre and material costs in the agenda view", async () => {
    renderPage({}, "?view=agenda");

    const results = await screen.findByRole("list", { name: "Results" });
    const chair = within(results).getByText("Shooting Star Chair").closest("a") as HTMLElement;
    expect(within(chair).getByText("Tables")).toBeTruthy();
    expect(within(chair).getByAltText("Wood").getAttribute("src")).toContain(
      "mysekai/thumbnail/material/item_wood_1.webp"
    );
    expect(within(chair).getByText("3")).toBeTruthy();
  });

  it("switches the view in the URL without reloading the list", async () => {
    renderPage();

    await fireEvent.click(screen.getByRole("button", { name: "Agenda" }));
    expect(kit.replaceState).toHaveBeenCalledWith("/classic/mysekai/fixtures/jp?view=agenda", {});
    expect(kit.goto).not.toHaveBeenCalled();
  });

  it("holds a character talk filter until Apply and keeps the other filters", async () => {
    renderPage({ tagIds: [61] });
    await fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    await fireEvent.click(await screen.findByRole("button", { name: "Hatsune Miku" }));
    expect(kit.goto).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(kit.goto).toHaveBeenLastCalledWith("/classic/mysekai/fixtures/jp?tag=61&chara=21", {
      reset: false
    });
  });

  it("shows the error alert with a retry when the list fails", async () => {
    renderPage({}, "", Promise.resolve(null));

    const alert = await screen.findByRole("alert");
    await fireEvent.click(within(alert).getByRole("button"));
    expect(kit.refreshAll).toHaveBeenCalled();
  });
});
