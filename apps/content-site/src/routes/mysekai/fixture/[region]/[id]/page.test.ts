import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MysekaiDetailPayload, MysekaiFixtureDetail } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import FixturePage from "./+page.svelte";

type PageData = ComponentProps<typeof FixturePage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  idLabel: "#",
  detailLoading: "Loading details...",
  imageUnavailable: "Image unavailable",
  internalResourceCodeLabel: "Internal Resource Code",
  "navigation.mysekaiFixtures": "Furniture",
  "mysekai.bonusRate": "Bonus rate",
  "mysekai.characterBonus": "Character bonus",
  "shared.game.character": "Character",
  "mysekai.colorVariants": "Color variants",
  "mysekai.craftCountLimit": "Craft limit",
  "mysekai.disassembleMaterials": "Disassembly returns",
  "mysekai.fixture.error": "This furniture could not be loaded.",
  "mysekai.fixture.notFound": "This furniture is not available in this region.",
  "mysekai.genre": "Genre",
  "mysekai.gridSize": "Size (W × D × H)",
  "mysekai.gridSizeValue": "{width} × {depth} × {height}",
  "mysekai.howToObtain": "How to obtain",
  "mysekai.layout.floor": "Floor",
  "mysekai.layoutType": "Placement",
  "mysekai.materialCosts": "Materials per craft",
  "mysekai.materialType.mineral": "Minerals",
  "mysekai.materialType.other": "Other",
  "mysekai.materialType.wood": "Wood",
  "mysekai.no": "No",
  "mysekai.obtainedByConvert": "Obtainable by exchange",
  "mysekai.quantity": "×{quantity}",
  "mysekai.settableSite": "Where it can be placed",
  "mysekai.site.home": "Outdoors only",
  "mysekai.sketchable": "Can be sketched",
  "mysekai.tags": "Tags",
  "mysekai.yes": "Yes"
};

const fixture: MysekaiFixtureDetail = {
  id: 1,
  name: "Shooting Star House",
  flavorText: "A house that sparkles.",
  assetbundleName: "mdl_mis0001_house_house1",
  mysekaiFixtureType: "normal",
  mysekaiSettableLayoutType: "floor",
  mysekaiSettableSiteType: "home",
  gridSize: { width: 12, depth: 12, height: 13 },
  mainGenre: { id: 2, name: "House" },
  subGenre: { id: 3, name: "Building" },
  tagIds: [10, 11],
  tags: [
    { id: 10, mysekaiFixtureTagType: "unit", name: "Leo/need" },
    { id: 11, mysekaiFixtureTagType: "series", name: "Shooting Star Room" }
  ],
  colorCode: "#ffffff",
  anotherColors: [{ colorCode: "#000000" }],
  blueprint: {
    id: 1,
    craftCountLimit: 1,
    isEnableSketch: true,
    isObtainedByConvert: false,
    materialCosts: [
      {
        material: { id: 1, name: "Wood of Feelings", mysekaiMaterialType: "wood" },
        quantity: 100
      },
      { material: { id: 40, name: "Nail", mysekaiMaterialType: "junk" }, quantity: 20 }
    ]
  },
  disassembleMaterials: [
    { material: { id: 3, name: "Iron", mysekaiMaterialType: "mineral" }, quantity: 5 }
  ],
  characterBonus: { gameCharacterIds: [1], bonusRate: 1 }
} as MysekaiFixtureDetail;

const renderPage = (payload: MysekaiDetailPayload<MysekaiFixtureDetail>) =>
  render(FixturePage, {
    data: {
      region: "jp",
      id: "1",
      payload: Promise.resolve(payload),
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp", id: "1" },
    form: null
  });

describe("furniture detail page", () => {
  it("opens with a hero of the genre, ID, name, description, tags, and facts", async () => {
    renderPage({ status: "ready", item: fixture });

    const heading = await screen.findByRole("heading", { level: 1, name: "Shooting Star House" });
    const hero = heading.closest("section")!;
    expect(within(hero).getByText("House / Building").className).toContain("badge-primary");
    expect(within(hero).getByText("#1")).toBeTruthy();
    expect(within(hero).getByText("A house that sparkles.")).toBeTruthy();
    const tags = within(hero).getByRole("list", { name: "Tags" });
    expect(
      within(tags)
        .getAllByRole("listitem")
        .map((tag) => tag.textContent)
    ).toEqual(["Leo/need", "Shooting Star Room"]);

    const facts = within(hero).getByTestId("fixture-facts");
    expect(
      [...facts.querySelectorAll("dt")].map((term) => [
        term.textContent?.trim(),
        term.nextElementSibling?.textContent?.trim()
      ])
    ).toEqual([
      ["Size (W × D × H)", "12 × 12 × 13"],
      ["Placement", "Floor"],
      ["Where it can be placed", "Outdoors only"],
      ["Craft limit", "1"]
    ]);
  });

  it("lists the materials per craft as rows linking to each material", async () => {
    renderPage({ status: "ready", item: fixture });

    const costs = await screen.findByRole("region", { name: "Materials per craft" });
    const rows = within(costs).getAllByRole("link");
    expect(rows.map((row) => row.getAttribute("href"))).toEqual([
      "/mysekai/material/jp/1",
      "/mysekai/material/jp/40"
    ]);
    expect(within(rows[0]!).getByText("Wood")).toBeTruthy();
    expect(within(rows[0]!).getByText("×100")).toBeTruthy();
    expect(within(rows[1]!).getByText("Other")).toBeTruthy();
  });

  it("keeps how to obtain, disassembly, character bonus, colors, and the resource code", async () => {
    renderPage({ status: "ready", item: fixture });

    const obtain = await screen.findByRole("region", { name: "How to obtain" });
    expect(within(obtain).getByText("Can be sketched").nextElementSibling?.textContent).toContain(
      "Yes"
    );
    expect(
      within(obtain).getByText("Obtainable by exchange").nextElementSibling?.textContent
    ).toContain("No");
    expect(within(obtain).getByText("mdl_mis0001_house_house1").tagName).toBe("CODE");

    const disassembly = screen.getByRole("region", { name: "Disassembly returns" });
    expect(within(disassembly).getByRole("link").getAttribute("href")).toBe(
      "/mysekai/material/jp/3"
    );
    expect(screen.getByRole("region", { name: "Character bonus" }).textContent).toContain(
      "Bonus rate"
    );
    const colors = screen.getByRole("region", { name: "Color variants" });
    expect(within(colors).getAllByRole("listitem")).toHaveLength(2);
  });

  it("puts the resource code in the hero when there is no blueprint", async () => {
    renderPage({
      status: "ready",
      item: {
        ...fixture,
        blueprint: undefined,
        disassembleMaterials: [],
        characterBonus: undefined
      }
    });

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(within(heading.closest("section")!).getByText("mdl_mis0001_house_house1")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "How to obtain" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Materials per craft" })).toBeNull();
  });

  it("keeps the error state", async () => {
    renderPage({ status: "error", item: null });

    expect(await screen.findByText("This furniture could not be loaded.")).toBeTruthy();
  });
});
