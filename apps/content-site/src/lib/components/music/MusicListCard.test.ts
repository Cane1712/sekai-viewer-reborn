import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MusicListCard from "./MusicListCard.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const displaySettings = vi.hoisted(() => ({ mosaickedSpoilerContent: false }));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => displaySettings
}));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(now);
  vi.stubGlobal("IntersectionObserver", undefined);
  displaySettings.mosaickedSpoilerContent = false;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderCard = (
  viewMode: "grid" | "agenda",
  overrides: Partial<{
    publishedAt: number | null;
    composer: string | null;
    assetBundleName: string | null;
    availableRegions: string[];
    regionLimited: boolean;
  }> = {},
  region: "jp" | "en" = "jp"
) =>
  render(MusicListCard, {
    href: "/music/jp/782",
    region,
    item: {
      id: "782",
      title: "Pushi",
      assetBundleName: "jacket_s_782",
      categories: ["mv_2d"],
      tags: ["vocaloid"],
      composer: "r-906",
      difficultyLevels: [
        { difficulty: "append", level: "34" },
        { difficulty: "master", level: "31" },
        { difficulty: "easy", level: "8" },
        { difficulty: "normal", level: "13" }
      ],
      publishedAt: now - 30 * day,
      ...overrides
    },
    viewMode,
    uiLocale: "en",
    idLabel: "#",
    jacketAltSuffix: "jacket",
    spoilerContentLabel: "Spoiler",
    regionLimitedLabel: "Exclusive",
    regionLimitedHint: "Not on the Japanese server",
    getCategoryLabel: (value: string) => `category:${value}`,
    getTagLabel: (value: string) => `tag:${value}`,
    getDifficultyLabel: (value: string) => value.toUpperCase()
  });

describe("MusicListCard", () => {
  it("shows the ID line above the title, the composer, release date, and coloured levels in game order", () => {
    const { getByRole, getByTestId } = renderCard("grid");

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/music/jp/782");
    expect(link.getAttribute("aria-label")).toBe("Pushi #782");
    const heading = getByRole("heading", { level: 2 });
    expect(heading.textContent?.trim()).toBe("Pushi");
    // The ID is a subtitle line directly above the title, not part of the meta line.
    const idLine = heading.previousElementSibling;
    expect(heading.parentElement?.tagName).toBe("HGROUP");
    expect(idLine?.textContent).toBe("#782");
    expect(idLine?.className).toContain("tabular-nums");
    expect(link.textContent).toContain("r-906");
    expect(link.textContent).toContain("11/06");
    expect(link.textContent).not.toContain("#782 · 11/06");
    expect(link.textContent?.match(/#782/g)).toHaveLength(1);

    const pills = Array.from(getByTestId("music-list-levels").children);
    expect(pills.map((pill) => pill.textContent?.trim())).toEqual(["8", "13", "31", "34"]);
    expect(pills[0]?.className).toContain("music-difficulty-easy");
    expect(pills[3]?.className).toContain("music-difficulty-append");
    expect(pills[0]?.getAttribute("title")).toBe("EASY 8");
  });

  it("keeps the jacket square and loads it only when visible", () => {
    const { container } = renderCard("grid");

    expect(container.querySelector(".aspect-square")).toBeTruthy();
  });

  it.each(["grid", "agenda"] as const)(
    "loads the jacket from the bucket that holds the song in the %s view",
    (viewMode) => {
      const cases: [string[] | undefined, string][] = [
        [["en", "jp"], "sekai-jp-assets"],
        [["en"], "sekai-en-assets"],
        [undefined, "sekai-en-assets"]
      ];
      for (const [availableRegions, bucket] of cases) {
        const { container, unmount } = renderCard(viewMode, { availableRegions }, "en");
        expect(container.querySelector("img")?.getAttribute("src")).toBe(
          `https://assets.example.test/${bucket}/music/jacket/jacket_s_782/jacket_s_782.webp`
        );
        unmount();
      }
    }
  );

  it("leaves tags and categories to the list view", () => {
    const grid = renderCard("grid");
    expect(grid.getByRole("link").textContent).not.toContain("tag:vocaloid");
    grid.unmount();

    const agenda = renderCard("agenda");
    const text = agenda.getByRole("link").textContent;
    expect(text).toContain("tag:vocaloid");
    expect(text).toContain("category:mv_2d");
    expect(text).toContain("#782 · 11/06");
    expect(agenda.container.querySelector("hgroup")).toBeNull();
  });

  it.each(["grid", "agenda"] as const)(
    "tags a region-exclusive song with its regions in the %s view",
    (viewMode) => {
      const { getByRole, getByTestId } = renderCard(viewMode, {
        availableRegions: ["kr", "en", "tw"],
        regionLimited: true
      });

      const tag = getByTestId("music-region-limited");
      // The hint is screen-reader text too, so its meaning does not depend on hover.
      expect(tag.textContent?.trim()).toBe("Exclusive · EN / TW / KR, Not on the Japanese server");
      expect(tag.querySelector(".sr-only")?.textContent).toBe(", Not on the Japanese server");
      expect(tag.getAttribute("title")).toBe("Not on the Japanese server");
      expect(getByRole("link").getAttribute("aria-label")).toBe(
        "Pushi #782, Exclusive · EN / TW / KR, Not on the Japanese server"
      );
    }
  );

  it.each([undefined, false])("shows no region tag when regionLimited is %s", (regionLimited) => {
    for (const viewMode of ["grid", "agenda"] as const) {
      const { queryByTestId, unmount } = renderCard(viewMode, {
        availableRegions: ["jp", "en"],
        ...(regionLimited === undefined ? {} : { regionLimited })
      });
      expect(queryByTestId("music-region-limited")).toBeNull();
      unmount();
    }
  });

  it("hides the region tag while a spoiler mosaic covers the jacket", () => {
    displaySettings.mosaickedSpoilerContent = true;
    const { queryByTestId } = renderCard("grid", {
      publishedAt: now + day,
      availableRegions: ["en"],
      regionLimited: true
    });

    expect(queryByTestId("music-region-limited")).toBeNull();
  });

  it("drops the date and composer when they are unknown", () => {
    const { getByRole } = renderCard("grid", { publishedAt: null, composer: null });

    const text = getByRole("link").textContent ?? "";
    expect(text).toContain("#782");
    expect(text).not.toContain(" · ");
    expect(text).not.toContain("r-906");
  });

  it("keeps the grid date line one line tall when the date is unknown", () => {
    const { getByRole, getByTestId } = renderCard("grid", { publishedAt: null });

    const dateLine = getByTestId("music-list-levels").parentElement?.previousElementSibling;
    expect(getByRole("link").textContent).not.toContain("11/06");
    expect(dateLine?.tagName).toBe("P");
    expect(dateLine?.textContent?.trim()).toBe("");
    expect(dateLine?.className).toContain("h-lh");
  });

  it("hides a mosaicked unreleased song until the first click reveals it", async () => {
    displaySettings.mosaickedSpoilerContent = true;
    const { getByRole, queryByRole } = renderCard("grid", { publishedAt: now + day });

    expect(queryByRole("heading")).toBeNull();
    const link = getByRole("link");
    expect(link.textContent).toContain("Spoiler");

    const allowed = await fireEvent.click(link);
    expect(allowed).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(getByRole("heading", { level: 2 }).textContent?.trim()).toBe("Pushi");
  });
});
