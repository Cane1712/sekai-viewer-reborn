import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CostumeListQuery, CostumeOutfit } from "#lib/domain/costume.js";
import type { MissionCharacterOption } from "#lib/domain/mission.js";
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

import CostumesPage from "./+page.svelte";

type PageData = ComponentProps<typeof CostumesPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  imageUnavailable: "Image unavailable",
  "navigation.costumes": "3D Costumes",
  "costume.characterAll": "All characters",
  "shared.game.character": "Character",
  "costume.charactersError": "The character list could not be loaded.",
  "costume.charactersLoading": "Loading characters...",
  "costume.count": "{count} costumes",
  "costume.empty": "No costumes match.",
  "costume.error": "Costumes could not be loaded.",
  "costume.loading": "Loading costumes...",
  "costume.rarity.normal": "Normal",
  "costume.rarity.rare": "Rare",
  "costume.rarityAll": "All rarities",
  "shared.game.rarity": "Rarity",
  "costume.results": "Results",
  "shared.action.tryAgain": "Try again",
  "costume.search": "Search costumes",
  "costume.searchAction": "Search",
  "costume.sortAscending": "Ascending",
  "costume.sortDescending": "Descending",
  "costume.sortOrder": "ID order",
  "costume.wearerCount": "Worn by {count}",
  "costume.wearerOnly": "{name} only"
};

const characters: MissionCharacterOption[] = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
];

const outfits: CostumeOutfit[] = [
  {
    id: 1,
    name: "School Uniform",
    rarity: "normal",
    characterIds: [1, 2, 3, 4, 5],
    thumbnailAssetbundleName: "body_default_01"
  },
  { id: 2, name: "Festival", rarity: "rare", characterIds: [21] },
  { id: 3, name: "No Wearers", rarity: "normal" }
];

const defaultQuery: CostumeListQuery = {
  name: "",
  rarity: null,
  characterId: null,
  sortOrder: "asc",
  spoiler: false
};

const renderPage = (
  query: Partial<CostumeListQuery> = {},
  total: number | null = 2310,
  characterList: Promise<MissionCharacterOption[] | null> = Promise.resolve(characters)
) =>
  render(CostumesPage, {
    data: {
      region: "jp",
      query: { ...defaultQuery, ...query },
      catalogue: Promise.resolve({
        items: outfits,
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

describe("Costumes page", () => {
  it("names the page and counts the costumes", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "3D Costumes" })).toBeTruthy();
    expect(await screen.findByText("2,310 costumes")).toBeTruthy();
  });

  it("leaves the count out when the API gives no total", async () => {
    renderPage({}, null);

    await screen.findByRole("link", { name: /School Uniform/ });
    expect(screen.queryByText(/costumes$/)).toBeNull();
  });

  it("shows who can wear each costume and marks rare ones", async () => {
    renderPage();

    const uniform = await screen.findByRole("link", { name: /School Uniform/ });
    expect(uniform.getAttribute("href")).toBe("/costume/jp/1");
    expect(within(uniform).getByText("Worn by 5")).toBeTruthy();
    expect(within(uniform).queryByText("Rare")).toBeNull();

    const festival = screen.getByRole("link", { name: /Festival/ });
    expect(within(festival).getByText("Hatsune Miku only")).toBeTruthy();
    expect(within(festival).getByText("Rare")).toBeTruthy();

    const none = screen.getByRole("link", { name: /No Wearers/ });
    expect(within(none).queryByText(/Worn by|only/)).toBeNull();
  });

  it("counts a single wearer whose name is not known", async () => {
    renderPage({}, 2310, Promise.resolve(null));

    const festival = await screen.findByRole("link", { name: /Festival/ });
    expect(within(festival).getByText("Worn by 1")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The character list could not be loaded."
    );
    expect(screen.queryByText("Costumes could not be loaded.")).toBeNull();
  });

  it("filters by rarity from the select and toggles the ID order", async () => {
    renderPage();
    const rarity = screen.getByRole("combobox", { name: "Rarity" }) as HTMLSelectElement;
    expect(rarity.value).toBe("");
    expect(rarity.options[0]?.textContent).toBe("All rarities");

    await fireEvent.change(rarity, { target: { value: "rare" } });
    expect(goto).toHaveBeenLastCalledWith("/costumes/jp?rarity=rare", { reset: false });

    await fireEvent.click(screen.getByRole("button", { name: "ID order: Descending" }));
    expect(goto).toHaveBeenLastCalledWith("/costumes/jp?sort_order=desc", { reset: false });
  });

  it("filters by character from the chip row", async () => {
    renderPage({ characterId: 21 });
    const row = await screen.findByRole("region", { name: "Character" });
    expect(
      within(row).getByRole("button", { name: "Hatsune Miku" }).getAttribute("aria-pressed")
    ).toBe("true");

    await fireEvent.click(within(row).getByRole("button", { name: "Ichika Hoshino" }));
    expect(goto).toHaveBeenLastCalledWith("/costumes/jp?character=1", { reset: false });

    await fireEvent.click(within(row).getByRole("button", { name: "All characters" }));
    expect(goto).toHaveBeenLastCalledWith("/costumes/jp", { reset: false });
  });

  it("draws the selected chip in the primary colour with its readable text colour", async () => {
    renderPage({ characterId: 21 });
    const row = await screen.findByRole("region", { name: "Character" });
    const selected = within(row).getByRole("button", { name: "Hatsune Miku" });
    const all = within(row).getByRole("button", { name: "All characters" });

    for (const name of ["btn", "btn-primary", "text-primary-content"]) {
      expect(selected.classList.contains(name)).toBe(true);
    }
    for (const name of ["btn-soft", "btn-ghost", "text-(--archive-text-strong)"]) {
      expect(selected.classList.contains(name)).toBe(false);
    }
    expect(all.getAttribute("aria-pressed")).toBe("false");
    expect(all.classList.contains("btn-ghost")).toBe(true);
    expect(all.classList.contains("text-primary-content")).toBe(false);
  });
});
