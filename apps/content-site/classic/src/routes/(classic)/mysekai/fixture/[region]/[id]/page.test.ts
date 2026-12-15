import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import commonMessages from "@platform/i18n-source/content-site/common.json";
import mysekaiMessages from "@platform/i18n-source/content-site/mysekai.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import type { MissionCharacterOption } from "#lib/domain/mission.js";
import type { MysekaiDetailPayload, MysekaiFixtureDetail } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";
import type { MysekaiFixtureTalk } from "#classic/mysekai-fixture-query.js";
import TextHarness from "#classic/components/mysekai/TextHarness.test-helper.svelte";
import { getClassicEnglish } from "#classic/i18n/messages.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "https://lab.test"
}));

import FixturePage from "./+page.svelte";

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
  anotherColors: [{ textureId: 2, colorCode: "#000000" }],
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

const characters = [
  { id: 1, name: "Ichika Hoshino", unit: "light_sound", unitName: "Leo/need" },
  { id: 21, name: "Hatsune Miku", unit: "piapro", unitName: "VIRTUAL SINGER" }
] as MissionCharacterOption[];

const renderPage = (
  payload: MysekaiDetailPayload<MysekaiFixtureDetail>,
  talks: MysekaiFixtureTalk[] = [],
  availableIn: string[] = []
) =>
  render(TextHarness, {
    props: {
      page: FixturePage as never,
      messages,
      props: {
        data: {
          region: "jp",
          id: "1",
          payload,
          talks: Promise.resolve(talks),
          characters: Promise.resolve(characters),
          availableIn
        },
        params: { region: "jp", id: "1" },
        form: null
      }
    }
  });

const rows = (): [string | undefined, string | undefined][] =>
  [...document.querySelectorAll("dt.cv-grid-out-label")].map((term) => [
    term.textContent?.trim(),
    term.nextElementSibling?.textContent?.replace(/\s+/g, " ").trim()
  ]);

describe("classic MySekai fixture detail page", () => {
  it("shows classic's rows in classic's order, then the Reborn extras", async () => {
    renderPage({ status: "ready", item: fixture });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Shooting Star House" })
    ).toBeTruthy();
    expect(rows().map(([label]) => label)).toEqual([
      "ID",
      "Title",
      "Internal Resource Code",
      "Regions",
      "Genre",
      "Subgenre",
      "Size",
      "Sequence",
      "Obtained by Convert",
      "Enable Sketch",
      "Assembled",
      "Disassembled",
      "Tags",
      "Material Cost",
      "Flavor Text",
      "Placement",
      "Where it can be placed",
      "Craft limit",
      "Disassembly returns",
      "Character bonus"
    ]);
    expect(Object.fromEntries(rows())).toMatchObject({
      ID: "1",
      Title: "Shooting Star House",
      "Internal Resource Code": "mdl_mis0001_house_house1",
      Genre: "House",
      Subgenre: "Building",
      "Obtained by Convert": "No",
      "Enable Sketch": "Yes"
    });
  });

  it("shows one image tab per colour", async () => {
    renderPage({ status: "ready", item: fixture });

    await screen.findByRole("heading", { level: 1, name: "Shooting Star House" });
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
      "#ffffff",
      "#000000"
    ]);
  });

  it("links each material cost to its material", async () => {
    renderPage({ status: "ready", item: fixture });

    await screen.findByRole("heading", { level: 1, name: "Shooting Star House" });
    const cost = screen.getByText("Material Cost").nextElementSibling as HTMLElement;
    expect(
      within(cost)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
    ).toEqual(["/classic/mysekai/material/jp/1", "/classic/mysekai/material/jp/40"]);
    expect(within(cost).getByText("100")).toBeTruthy();
  });

  it("links each character talk to the story reader", async () => {
    renderPage({ status: "ready", item: fixture }, [
      { id: 3, characterUnitIds: [1] },
      { id: 4, characterUnitIds: [1, 21] }
    ]);

    const talks = await screen.findByTestId("fixture-talks");
    expect(
      within(talks)
        .getAllByRole("link")
        .map((link) => [link.getAttribute("aria-label"), link.getAttribute("href")])
    ).toEqual([
      ["Read the talk of Ichika Hoshino", "https://lab.test/story-reader/jp/mysekai-talk/3"],
      [
        "Read the talk of Ichika Hoshino, Hatsune Miku",
        "https://lab.test/story-reader/jp/mysekai-talk/4"
      ]
    ]);
  });

  it("shows not found and the error state", async () => {
    renderPage({ status: "notFound", item: null });
    expect(await screen.findByRole("heading", { level: 1, name: "Not Found" })).toBeTruthy();
    cleanup();

    renderPage({ status: "error", item: null });
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});

describe("classic MySekai fixture detail page, other regions", () => {
  it("links the region that has a fixture this region lacks", async () => {
    render(TextHarness, {
      props: {
        page: FixturePage as never,
        messages,
        props: {
          data: {
            region: "en",
            id: "1",
            payload: { status: "notFound", item: null },
            talks: Promise.resolve([]),
            characters: Promise.resolve([]),
            availableIn: ["jp"]
          },
          params: { region: "en", id: "1" },
          form: null
        }
      }
    });

    const chip = (await screen.findByText("JP")).closest("a");
    expect(chip?.getAttribute("href")).toBe("/classic/mysekai/fixture/jp/1");
  });
});
