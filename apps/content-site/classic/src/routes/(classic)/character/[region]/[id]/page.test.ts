import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClassicCharacterDetail } from "#classic/character-classic.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/character/jp/21"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import CharacterPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const miku: ClassicCharacterDetail = {
  id: 21,
  name: "初音 ミク",
  ruby: "はつね みく",
  gender: "female",
  unit: "piapro",
  unitName: "VIRTUAL SINGER",
  colors: {
    colorCode: "#33ccbb",
    skinColorCode: "#fff5e8",
    skinShadowColorCode1: null,
    skinShadowColorCode2: null
  },
  profile: [
    { key: "birthday", value: "8月31日" },
    { key: "height", value: "158cm" }
  ],
  supportUnits: [{ unit: "idol", unitName: "MORE MORE JUMP!" }]
};

const renderPage = (character: ClassicCharacterDetail | null = miku, loadFailed = false) =>
  render(CharacterPage, {
    data: {
      region: "jp",
      characterId: "21",
      payload: { character, loadFailed },
      romanizedName: character ? "Hatsune Miku" : null,
      regions: character ? ["jp", "en"] : [],
      availableIn: character ? [] : ["jp"],
      characterRanks: Promise.resolve({ items: [], loadFailed: false }),
      characterMissions: Promise.resolve({ items: [], loadFailed: false })
    } as unknown as PageData
  } as never);

const row = (label: string): HTMLElement =>
  screen.getByText(label, { selector: "dt" }).closest("dl") as HTMLElement;

describe("character detail page", () => {
  it("shows classic's art tabs, character rows and profile rows", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "初音 ミク" }).className).toContain(
      "cv-page-header"
    );
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
      "Character",
      "Name Label (horizontal)",
      "Name Label (vertical)"
    ]);
    expect(within(row("ID")).getByText("21")).toBeTruthy();
    expect(within(row("Furigana")).getByText("はつね みく")).toBeTruthy();
    expect(within(row("Gender")).getByText("Female")).toBeTruthy();
    expect(within(row("Unit")).getByRole("link").getAttribute("href")).toContain("/unit/jp/piapro");
    expect(within(row("Image Color")).getByText("#33ccbb")).toBeTruthy();
    expect(within(row("Birthday")).getByText("8月31日")).toBeTruthy();
    expect(within(row("Height")).getByText("158cm")).toBeTruthy();
    expect(screen.queryByText("Voice Actor")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Profile" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Game Data" })).toBeTruthy();
    expect(within(row("Romanized Name")).getByText("Hatsune Miku")).toBeTruthy();
    expect(screen.getByRole("link", { name: "EN" }).getAttribute("href")).toContain(
      "/character/en/21"
    );
  });

  it("links the support units to their unit pages", () => {
    renderPage();

    const section = screen.getByRole("heading", { level: 2, name: "Support Unit" });
    expect(section).toBeTruthy();
    expect(screen.getByText("MORE MORE JUMP!").closest("a")?.getAttribute("href")).toContain(
      "/unit/jp/idol"
    );
  });

  it("reads the cards when the Card block opens", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        items: [
          {
            id: 81,
            prefix: "誰もが知る歌姫",
            assetbundleName: "res021_no001",
            attr: "cute",
            rarityType: "rarity_1",
            trained: false
          }
        ]
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    await fireEvent.click(screen.getByRole("button", { name: "Card" }));

    const link = await screen.findByTitle("誰もが知る歌姫");
    expect(link.getAttribute("href")).toContain("/card/jp/81");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("/character/jp/21/cards");
    expect(screen.getByText("Open in card list").closest("a")?.getAttribute("href")).toContain(
      "/cards/jp?character=21"
    );
  });

  it("explains a character the region does not have", () => {
    renderPage(null);

    expect(
      screen.getByRole("alert").textContent?.includes("not available in the selected region")
    ).toBe(true);
    expect(screen.getByRole("link", { name: "JP" }).getAttribute("href")).toContain(
      "/character/jp/21"
    );
  });
});
