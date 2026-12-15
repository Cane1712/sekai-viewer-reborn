import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => ({ contentDisplay: { showSpoilerContent: false } })
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import HomePage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pending = new Promise<never>(() => {});
const renderPage = (initialRegion = "jp") =>
  render(HomePage, {
    data: {
      initialRegion,
      versionsByRegion: {},
      multiPlayVersions: pending,
      initialCard: pending,
      initialNews: pending,
      initialLatestData: pending
    } as unknown as PageData
  });

const shortcut = (name: string): HTMLAnchorElement | null =>
  screen.queryByRole("link", { name }) as HTMLAnchorElement | null;

describe("classic home page", () => {
  it("links the tool and story pages of this site, and the tracker only in a region it covers", () => {
    renderPage("en");

    expect(shortcut("Song Recommender")?.getAttribute("href")).toBe("/classic/music-recommender");
    expect(shortcut("Event Tracker")?.getAttribute("href")).toBe("/classic/tracker/en");
    expect(shortcut("Story Reader")?.getAttribute("href")).toBe("/classic/story-reader");
    expect(shortcut("Settings")).not.toBeNull();

    cleanup();
    renderPage("cn");
    expect(shortcut("Event Tracker")).toBeNull();
  });

  it("shows the birthday banner from the browser clock once mounted", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-05T15:00:01Z") });
    renderPage();

    await vi.waitFor(() =>
      expect(screen.getByAltText("banner").getAttribute("src")).toContain("banner-shizuku")
    );
  });
});
