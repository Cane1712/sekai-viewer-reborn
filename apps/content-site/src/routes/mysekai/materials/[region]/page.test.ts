import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MysekaiMaterial } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

const kit = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  url: new URL("http://localhost/mysekai/materials/jp")
}));
vi.mock("$app/navigation", () => ({
  goto: kit.goto,
  refreshAll: kit.refreshAll,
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

import MaterialsPage from "./+page.svelte";

type PageData = ComponentProps<typeof MaterialsPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  kit.url = new URL("http://localhost/mysekai/materials/jp");
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  "shared.game.rarity": "Rarity",
  "navigation.mysekaiMaterials": "Materials",
  "mysekai.all": "All",
  "mysekai.empty": "Nothing matches.",
  "mysekai.error": "This list could not be loaded.",
  "mysekai.loading": "Loading...",
  "mysekai.material.count": "{count, plural, one {# material} other {# materials}}",
  "mysekai.material.search": "Search materials",
  "mysekai.materialType": "Material type",
  "mysekai.materialType.mineral": "Minerals",
  "mysekai.materialType.other": "Other",
  "mysekai.materialType.plant": "Plants",
  "mysekai.materialType.wood": "Wood",
  "shared.action.tryAgain": "Try again",
  "mysekai.searchAction": "Search"
};

const materials: MysekaiMaterial[] = [
  {
    id: 1,
    name: "Wood of Feelings",
    mysekaiMaterialType: "wood",
    mysekaiMaterialRarityType: "rarity_1",
    iconAssetbundleName: "item_wood_1",
    sites: [
      { id: 5, name: "First Meadow" },
      { id: 7, name: "Flower Field" }
    ],
    gameCharacterIds: []
  },
  {
    id: 7,
    name: "Diamond",
    mysekaiMaterialType: "mineral",
    mysekaiMaterialRarityType: "rarity_2",
    iconAssetbundleName: "item_mineral_7",
    sites: [],
    gameCharacterIds: []
  },
  {
    id: 40,
    name: "Nail",
    mysekaiMaterialType: "junk",
    sites: [{ id: 8, name: "Forgotten Place" }],
    gameCharacterIds: []
  }
];

const renderPage = (
  search = "",
  list: Promise<MysekaiMaterial[] | null> = Promise.resolve(materials)
) => {
  kit.url = new URL(`http://localhost/mysekai/materials/jp${search}`);
  return render(MaterialsPage, {
    data: {
      region: "jp",
      materials: list,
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

describe("MySekai materials page", () => {
  it("names the page, counts the materials, and shows each row's rarity and sites", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Materials" })).toBeTruthy();
    expect(await screen.findByText("3 materials")).toBeTruthy();

    const wood = screen.getByRole("link", { name: /Wood of Feelings/ });
    expect(wood.getAttribute("href")).toBe("/mysekai/material/jp/1");
    expect(within(wood).getByText("Rarity 1")).toBeTruthy();
    const sites = within(wood).getByText("First Meadow · Flower Field");
    expect(sites.getAttribute("title")).toBe("First Meadow · Flower Field");
    expect(sites.className).toContain("truncate");

    // A material without sites shows no site line, and one without a rarity no pill.
    const diamond = screen.getByRole("link", { name: /Diamond/ });
    expect(diamond.querySelector("[title]")).toBeNull();
    expect(screen.getByRole("link", { name: /Nail/ }).textContent).not.toContain("Rarity");
  });

  it("switches material types from the tabs, by pointer and by arrow key", async () => {
    renderPage("?name=wood");
    const tablist = screen.getByRole("tablist", { name: "Material type" });
    expect(
      within(tablist)
        .getAllByRole("tab")
        .map((tab) => tab.textContent?.trim())
    ).toEqual(["All", "Wood", "Minerals", "Plants", "Other"]);
    const all = within(tablist).getByRole("tab", { name: "All" });
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(all.tabIndex).toBe(0);

    await fireEvent.click(within(tablist).getByRole("tab", { name: "Minerals" }));
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/materials/jp?type=mineral&name=wood", {
      reset: false
    });

    await fireEvent.keyDown(all, { key: "ArrowLeft" });
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/materials/jp?type=other&name=wood", {
      reset: false
    });
    expect(document.activeElement).toBe(within(tablist).getByRole("tab", { name: "Other" }));
  });

  it("shows the chosen type in a tabpanel labelled by its tab and counts its materials", async () => {
    renderPage("?type=other");

    const other = screen.getByRole("tab", { name: "Other" });
    expect(other.getAttribute("aria-selected")).toBe("true");
    const panel = screen.getByRole("tabpanel");
    expect(panel.id).toBe("material-results");
    expect(panel.getAttribute("aria-labelledby")).toBe(other.id);
    expect(await within(panel).findByText("Nail")).toBeTruthy();
    expect(within(panel).queryByText("Diamond")).toBeNull();
    expect(screen.getByText("1 material")).toBeTruthy();

    await fireEvent.keyDown(other, { key: "Home" });
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/materials/jp", { reset: false });
  });

  it("keeps the type and the search in the region switch links", () => {
    renderPage("?type=wood&name=oak%20tree");

    const regionLinks = [...document.querySelectorAll<HTMLAnchorElement>("a[data-region-option]")];
    expect(regionLinks.length).toBeGreaterThan(0);
    for (const link of regionLinks) {
      expect(link.getAttribute("href")).toMatch(
        /^\/mysekai\/materials\/[a-z]+\?type=wood&name=oak%20tree$/
      );
    }
  });

  it("falls back to All for an unknown type", async () => {
    renderPage("?type=foo");

    const all = screen.getByRole("tab", { name: "All" });
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(all.id);
    expect(await screen.findByText("3 materials")).toBeTruthy();
  });

  it("keeps the error state inside the tabpanel without a count", async () => {
    renderPage("", Promise.resolve(null));

    const panel = screen.getByRole("tabpanel");
    expect(await within(panel).findByText("This list could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/materials$/)).toBeNull();
  });
});
