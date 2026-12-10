import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MusicDetail } from "#lib/domain/music-detail.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import MusicDifficultyCard from "./MusicDifficultyCard.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

afterEach(cleanup);

const renderCard = (
  difficulties: MusicDetail["difficulties"],
  regions: { region: SupportedRegion; chartRegion: SupportedRegion } = {
    region: "jp",
    chartRegion: "jp"
  }
) =>
  render(MusicDifficultyCard, {
    music: { id: "782", difficulties } as unknown as MusicDetail,
    ...regions,
    displayLocale: "en",
    difficultyLabel: "Difficulty",
    levelLabel: "Level",
    noteCountLabel: "Notes",
    chartPreviewLabel: "Chart preview",
    chartPreviewLinkLabel: "{difficulty} chart preview",
    opensInNewWindowLabel: "Opens in a new window",
    noDifficulties: "No difficulty data available.",
    getDifficultyLabel: (value: string) => value.toUpperCase()
  });

describe("MusicDifficultyCard", () => {
  it("lists difficulties in game order with level, note count, bar, and chart link", () => {
    const { getByRole, getAllByTestId, getAllByRole } = renderCard([
      { difficulty: "master", level: 31, playLevel: 31, noteCount: 1476 },
      { difficulty: "easy", level: 8, playLevel: 8, noteCount: 312 },
      { difficulty: "append", level: 34, playLevel: 34, noteCount: 1802 }
    ]);

    expect(getByRole("heading", { level: 2, name: "Difficulty" })).toBeTruthy();
    const rows = getAllByTestId("music-difficulty-row");
    expect(rows.map((row) => row.querySelector("th")?.textContent?.trim())).toEqual([
      "EASY",
      "MASTER",
      "APPEND"
    ]);

    const easy = rows[0]!;
    expect(easy.querySelector(".music-difficulty-badge")?.className).toContain(
      "music-difficulty-easy"
    );
    expect(easy.querySelector(".music-difficulty-badge")?.textContent?.trim()).toBe("8");
    expect(easy.textContent).toContain("312 Notes");
    expect(rows[2]!.textContent).toContain("1,802 Notes");
    expect(
      (easy.querySelector('[aria-hidden="true"] > div') as HTMLElement | null)?.style.width
    ).toBe("17%");
    expect(
      (rows[2]!.querySelector('[aria-hidden="true"] > div') as HTMLElement | null)?.style.width
    ).toBe("100%");

    const links = getAllByRole("link", { name: /chart preview/ });
    expect(links).toHaveLength(3);
    expect(links[0]?.getAttribute("aria-label")).toBe("EASY chart preview (Opens in a new window)");
    expect(links[0]?.textContent).toContain("Chart preview");
    expect(links[0]?.getAttribute("target")).toBe("_blank");
    expect(links[0]?.getAttribute("href")).toContain("782");
    expect(links[0]?.getAttribute("href")).toContain("easy");
  });

  it("links the chart preview of the chart region, not the page region", () => {
    const { getByRole } = renderCard(
      [{ difficulty: "expert", level: 26, playLevel: 26, noteCount: 900 }],
      { region: "en", chartRegion: "jp" }
    );

    const href = getByRole("link", { name: /chart preview/ }).getAttribute("href");
    expect(href).toContain("/jp/0782/expert.png");
    expect(href).not.toContain("/en/");
  });

  it("says so when there are no difficulties", () => {
    const { getByText, queryByRole } = renderCard([]);

    expect(getByText("No difficulty data available.")).toBeTruthy();
    expect(queryByRole("table")).toBeNull();
  });
});
