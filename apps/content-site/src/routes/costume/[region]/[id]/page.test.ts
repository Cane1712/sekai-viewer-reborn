import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CostumeOutfitDetail } from "#lib/domain/costume.js";
import type { MysekaiDetailPayload } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import CostumePage from "./+page.svelte";

type PageData = ComponentProps<typeof CostumePage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  idLabel: "#",
  detailLoading: "Loading details...",
  imageUnavailable: "Image unavailable",
  "navigation.costumes": "3D Costumes",
  "shared.game.character": "Character",
  "costume.characters": "Characters",
  "costume.colors": "Colors",
  "costume.designer": "Designer",
  "costume.detailError": "This costume could not be loaded.",
  "costume.howToObtain": "How to obtain",
  "costume.notFound": "This costume doesn't exist in this region.",
  "costume.part.body": "Outfit",
  "costume.part.hair": "Hair",
  "costume.part.head": "Head",
  "costume.publishedAt": "Published",
  "costume.rarity.normal": "Normal",
  "costume.rarity.rare": "Rare",
  "costume.wornBy": "Worn by"
};

// One row per character, part, and color, as the API lists them: characters share the
// body thumbnails, and the unique head belongs to one character.
const outfit: CostumeOutfitDetail = {
  id: 29001,
  name: "Twinkle Sound",
  designer: "-",
  rarity: "rare",
  characterIds: [1, 2],
  colorIds: [1, 2],
  partTypes: ["body", "head"],
  thumbnailAssetbundleName: "cos0029_body",
  colors: [
    { id: 1, name: "Original" },
    { id: 2, name: "Another 1" }
  ],
  costumes: [
    {
      id: 1,
      colorId: 1,
      partType: "body",
      characterId: 1,
      thumbnailAssetbundleName: "cos0029_body",
      howToObtain: "Gacha"
    },
    {
      id: 2,
      colorId: 1,
      partType: "body",
      characterId: 2,
      thumbnailAssetbundleName: "cos0029_body",
      howToObtain: "Gacha"
    },
    {
      id: 3,
      colorId: 2,
      partType: "body",
      characterId: 1,
      thumbnailAssetbundleName: "cos0029_body_01",
      howToObtain: "Gacha"
    },
    {
      id: 4,
      colorId: 2,
      partType: "body",
      characterId: 2,
      thumbnailAssetbundleName: "cos0029_body_01",
      howToObtain: "Shop"
    },
    {
      id: 5,
      colorId: 1,
      partType: "head",
      characterId: 1,
      thumbnailAssetbundleName: "cos0029_unique_head"
    }
  ]
};

const renderPage = (payload: MysekaiDetailPayload<CostumeOutfitDetail>) =>
  render(CostumePage, {
    data: {
      region: "jp",
      id: "29001",
      payload: Promise.resolve(payload),
      characters: Promise.resolve([
        { id: 1, name: "Ichika", unit: null, unitName: null },
        { id: 2, name: "Saki", unit: null, unitName: null }
      ]),
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp", id: "29001" },
    form: null
  });

describe("costume detail page", () => {
  it("opens with a hero of the image, the rarity and ID tags, the name, and the facts", async () => {
    renderPage({ status: "ready", item: outfit });

    const heading = await screen.findByRole("heading", { level: 1, name: "Twinkle Sound" });
    const hero = heading.closest("section")!;
    const rare = within(hero).getByText("Rare");
    expect(rare.className).toContain("badge-warning");
    expect(within(hero).getByText("#29001")).toBeTruthy();

    const facts = within(hero).getByTestId("costume-facts");
    const fact = (label: string) => within(facts).getByText(label).nextElementSibling?.textContent;
    expect(fact("How to obtain")).toContain("Gacha");
    expect(fact("How to obtain")).toContain("Shop");
    // The "Worn by" panel title carries the wearer count, so the facts do not repeat it.
    expect(within(facts).queryByText("Characters")).toBeNull();
    expect(fact("Colors")?.trim()).toBe("2");
    // A designer of "-" names none.
    expect(within(facts).queryByText("Designer")).toBeNull();
    // Two ways to obtain take a row of their own; the one other fact fills the next row.
    expect(within(facts).getByText("How to obtain").parentElement?.className).toContain(
      "col-span-full"
    );
    expect(facts.className).toContain("grid-cols-1");
    // The frame is a small square around the 128px thumbnail, not a full-width column.
    expect(within(hero).getByTestId("detail-hero-frame").className).toContain("size-40");
  });

  it("uses one column per fact, up to three, when no fact needs a row of its own", async () => {
    renderPage({
      status: "ready",
      item: {
        ...outfit,
        designer: "Someone",
        costumes: (outfit.costumes ?? []).map((costume) => ({ ...costume, howToObtain: "Gacha" }))
      }
    });

    await screen.findByRole("heading", { level: 1 });
    const facts = screen.getByTestId("costume-facts");
    expect(facts.children).toHaveLength(3);
    expect(facts.className).toContain("sm:grid-cols-3");
    expect(within(facts).getByText("How to obtain").parentElement?.className).not.toContain(
      "col-span-full"
    );
  });

  it("groups the color variants by part, each thumbnail once, beside who can wear it", async () => {
    renderPage({ status: "ready", item: outfit });

    const colors = await screen.findByRole("region", { name: "Colors" });
    const outfitGroup = within(colors).getByRole("group", { name: /Outfit/ });
    expect(outfitGroup.querySelector("h3")?.textContent).toMatch(/Outfit\s*· 2/);
    const outfitTiles = within(outfitGroup).getAllByRole("listitem");
    expect(outfitTiles.map((tile) => tile.getAttribute("title"))).toEqual([
      "Outfit · Original",
      "Outfit · Another 1"
    ]);
    const headGroup = within(colors).getByRole("group", { name: /Head/ });
    expect(within(headGroup).getAllByRole("listitem")).toHaveLength(1);

    const wornBy = screen.getByRole("region", { name: /Worn by/ });
    expect(wornBy.querySelector("h2")?.textContent).toMatch(/Worn by\s*2/);
    expect(
      within(wornBy)
        .getAllByRole("listitem")
        .map((item) => item.title)
    ).toEqual(["Ichika", "Saki"]);
  });

  it("names a variant of a color without a name by the color ID", async () => {
    renderPage({
      status: "ready",
      item: { ...outfit, colors: [{ id: 1, name: "Original" }, { id: 2 }] }
    });

    const colors = await screen.findByRole("region", { name: "Colors" });
    const tiles = within(within(colors).getByRole("group", { name: /Outfit/ })).getAllByRole(
      "listitem"
    );
    expect(tiles.map((tile) => tile.getAttribute("title"))).toEqual([
      "Outfit · Original",
      "Outfit · #2"
    ]);
    expect(within(tiles[1]!).getByRole("img", { hidden: true }).getAttribute("alt")).toBe(
      "Outfit · #2"
    );
  });

  it("keeps the error state", async () => {
    renderPage({ status: "error", item: null });

    expect(await screen.findByText("This costume could not be loaded.")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("keeps the not-found state", async () => {
    renderPage({ status: "notFound", item: null });

    expect(await screen.findByText("This costume doesn't exist in this region.")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });
});
