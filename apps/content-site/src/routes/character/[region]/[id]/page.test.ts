import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { CharacterDetail } from "#lib/domain/character.js";

import "#lib/icons/mdi.js";
import CharacterPage from "./+page.svelte";
import { STAGE_CARD_CLASS, STAGE_TITLE_CLASS } from "#lib/styles/stage-card.js";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
});

const character: CharacterDetail = {
  id: "21",
  firstName: "初音",
  givenName: "ミク",
  name: "初音 ミク",
  romanizedName: "HATSUNE MIKU",
  height: 158,
  seq: 21,
  unit: "piapro",
  unitRecord: null,
  unitName: "VIRTUAL SINGER",
  profile: null,
  relatedCards: [],
  relatedCardTotal: 0
};

const renderPage = () =>
  render(CharacterPage, {
    data: {
      region: "jp",
      characterId: "21",
      uiLocale: "en",
      i18nMessages: {},
      payload: Promise.resolve({ character, loadFailed: false }),
      characterRanks: Promise.resolve({ items: [], loadFailed: false }),
      characterMissions: Promise.resolve({ items: [], loadFailed: false }),
      availableRegions: Promise.resolve(["jp"])
    } as unknown as PageData
  });

describe("character detail sections", () => {
  it("switches tab panels with the arrow, Home, and End keys", async () => {
    renderPage();
    const [profile, rank, missions] = await screen.findAllByRole("tab");
    const panel = (tab: HTMLElement): HTMLElement =>
      document.getElementById(tab.getAttribute("aria-controls") ?? "")!;

    expect(profile?.getAttribute("aria-selected")).toBe("true");
    expect(panel(profile!).hidden).toBe(false);
    expect(panel(rank!).hidden).toBe(true);

    await fireEvent.keyDown(profile!, { key: "ArrowRight" });
    expect(rank?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(rank);
    expect(panel(rank!).hidden).toBe(false);
    expect(panel(profile!).hidden).toBe(true);

    await fireEvent.keyDown(rank!, { key: "End" });
    expect(missions?.getAttribute("aria-selected")).toBe("true");
    expect(panel(missions!).hidden).toBe(false);

    await fireEvent.keyDown(missions!, { key: "Home" });
    expect(profile?.getAttribute("aria-selected")).toBe("true");
    expect(profile?.getAttribute("tabindex")).toBe("0");
    expect(rank?.getAttribute("tabindex")).toBe("-1");
  });

  it("opens with the stage card without a backdrop and the shared title scale", async () => {
    renderPage();
    const heading = await screen.findByRole("heading", { level: 1, name: "初音 ミク" });

    expect(heading.className).toBe(STAGE_TITLE_CLASS);
    expect(heading.closest("article")?.className).toBe(STAGE_CARD_CLASS);
  });

  it("keeps the facts row with not-available values when the profile is missing", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "初音 ミク" });

    expect(screen.getByText("HATSUNE MIKU").getAttribute("lang")).toBe("ja-Latn");
    expect(screen.getAllByText("Not available")).toHaveLength(2);
    expect(screen.getByText("158 cm")).toBeTruthy();
  });
});
