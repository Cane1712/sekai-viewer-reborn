import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ tools: "", mediaLab: "" }));
vi.mock("$app/env/public", async (importOriginal) => {
  const original = await importOriginal<Record<string, string>>();
  return {
    ...original,
    PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test",
    get PUBLIC_TOOLS_SITE_BASE_URL() {
      return env.tools;
    },
    get PUBLIC_MEDIA_LAB_SITE_BASE_URL() {
      return env.mediaLab;
    }
  };
});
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
  env.tools = "";
  env.mediaLab = "";
});

const pending = new Promise<never>(() => {});
const renderPage = (initialRegion = "jp") =>
  render(HomePage, {
    data: {
      initialRegion,
      versionsByRegion: {},
      multiPlayVersions: pending,
      announcements: pending,
      initialCard: pending,
      initialNews: pending,
      initialLatestData: pending
    } as unknown as PageData
  });

const shortcut = (name: string): HTMLAnchorElement | null =>
  screen.queryByRole("link", { name }) as HTMLAnchorElement | null;

describe("classic home page", () => {
  it("leaves out the shortcuts into other sites while those sites are not configured", () => {
    renderPage();

    expect(shortcut("Song Recommender")).toBeNull();
    expect(shortcut("Event Tracker")).toBeNull();
    expect(shortcut("Story Reader")).toBeNull();
    expect(shortcut("Settings")).not.toBeNull();
  });

  it("links the configured sites, and the tracker only in a region it covers", () => {
    env.tools = "https://tools.example.test/";
    env.mediaLab = "https://media.example.test";
    renderPage("en");

    expect(shortcut("Song Recommender")?.href).toBe("https://tools.example.test/music-recommender");
    expect(shortcut("Event Tracker")?.href).toBe("https://tools.example.test/tracker/en");
    expect(shortcut("Story Reader")?.href).toBe("https://media.example.test/story-reader");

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
