import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MysekaiDetailPayload, MysekaiMaterialDetail } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import MaterialPage from "./+page.svelte";

type PageData = ComponentProps<typeof MaterialPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  idLabel: "#",
  "shared.game.rarity": "Rarity",
  detailLoading: "Loading details...",
  imageUnavailable: "Image unavailable",
  internalResourceCodeLabel: "Internal Resource Code",
  "navigation.mysekaiMaterials": "Materials",
  "mysekai.fixture.count": "{count} furniture items",
  "mysekai.gatheredAt": "Gathered at",
  "mysekai.material.error": "This material could not be loaded.",
  "mysekai.material.notFound": "This material is not available in this region.",
  "mysekai.materialType": "Material type",
  "mysekai.materialType.wood": "Wood",
  "mysekai.quantity": "×{quantity}",
  "mysekai.usedBy": "Used to craft",
  "mysekai.usedByEmpty": "No furniture uses this material."
};

const material: MysekaiMaterialDetail = {
  id: 1,
  name: "Wood of Feelings",
  description: "Wood made of your feelings.",
  mysekaiMaterialType: "wood",
  mysekaiMaterialRarityType: "rarity_1",
  iconAssetbundleName: "item_wood_1",
  sites: [
    { id: 5, name: "First Meadow" },
    { id: 7, name: "Flower Field" }
  ],
  gameCharacterIds: [],
  usedBy: [
    { fixture: { id: 1, name: "Shooting Star House", assetbundleName: "house1" }, quantity: 100 },
    { fixture: { id: 2, name: "Shooting Star Wall", assetbundleName: "wall1" }, quantity: 30 }
  ]
};

const renderPage = (payload: MysekaiDetailPayload<MysekaiMaterialDetail>) =>
  render(MaterialPage, {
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

describe("material detail page", () => {
  it("opens with a hero of the type, rarity, ID, name, description, sites, and code", async () => {
    renderPage({ status: "ready", item: material });

    const heading = await screen.findByRole("heading", { level: 1, name: "Wood of Feelings" });
    const hero = heading.closest("section")!;
    expect(within(hero).getByText("Wood").closest(".badge")?.className).toContain("badge-primary");
    expect(within(hero).getByText("Rarity 1")).toBeTruthy();
    expect(within(hero).getByText("#1")).toBeTruthy();
    expect(within(hero).getByText("Wood made of your feelings.")).toBeTruthy();
    const sites = within(hero).getByRole("list", { name: "Gathered at" });
    expect(
      within(sites)
        .getAllByRole("listitem")
        .map((site) => site.textContent)
    ).toEqual(["First Meadow", "Flower Field"]);
    expect(within(hero).getByText("item_wood_1").tagName).toBe("CODE");
  });

  it("lists the furniture it is used in with the count and each quantity", async () => {
    renderPage({ status: "ready", item: material });

    const usedBy = await screen.findByRole("region", { name: /Used to craft/ });
    expect(within(usedBy).getByText("2 furniture items")).toBeTruthy();
    const tiles = within(usedBy).getAllByRole("link");
    expect(tiles.map((tile) => tile.getAttribute("href"))).toEqual([
      "/mysekai/fixture/jp/1",
      "/mysekai/fixture/jp/2"
    ]);
    expect(within(tiles[0]!).getByText("×100")).toBeTruthy();
    expect(within(tiles[1]!).getByText("Shooting Star Wall").className).toContain("line-clamp-2");
  });

  it("says when no furniture uses the material", async () => {
    renderPage({ status: "ready", item: { ...material, usedBy: [] } });

    expect(await screen.findByText("No furniture uses this material.")).toBeTruthy();
    expect(screen.queryByText(/furniture items/)).toBeNull();
  });

  it("keeps the not-found state", async () => {
    renderPage({ status: "notFound", item: null });

    expect(await screen.findByText("This material is not available in this region.")).toBeTruthy();
  });
});
