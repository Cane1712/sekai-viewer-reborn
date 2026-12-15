import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MUSIC_LIST_QUERY, type MusicListQueryState } from "#classic/music-list-query.js";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/state", () => import("./page-state.test-helper.svelte.js"));
vi.mock("$app/navigation", async () => {
  const { shallowGoto } = await import("./page-state.test-helper.svelte.js");
  goto.mockImplementation(async (target: string | URL, options?: { shallow?: boolean }) =>
    shallowGoto(target, options)
  );
  return {
    goto,
    refreshAll: vi.fn(async () => {}),
    beforeNavigate: vi.fn(),
    afterNavigate: vi.fn(),
    onNavigate: vi.fn()
  };
});
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => ({ contentDisplay: { showSpoilerContent: false } })
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/musics/jp"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import { page } from "./page-state.test-helper.svelte.js";
import MusicsPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  goto.mockClear();
  localStorage.clear();
});

const renderPage = (query: Partial<MusicListQueryState> = {}, search = "") => {
  page.url = new URL(`http://localhost/classic/musics/jp${search}`);
  return render(MusicsPage, {
    data: {
      region: "jp",
      query: { ...DEFAULT_MUSIC_LIST_QUERY, ...query },
      page: 1,
      catalogue: Promise.resolve({
        items: [],
        pagination: { page: 1, pageSize: 24, total: 0, hasNext: false }
      }),
      regionDataNotReady: Promise.resolve(false),
      characters: Promise.resolve([]),
      unitProfiles: Promise.resolve({ idol: "MORE MORE JUMP!", street: "Vivid BAD SQUAD" })
    } as unknown as PageData
  });
};

const pressed = (name: string): string | null =>
  screen.getByRole("button", { name }).getAttribute("aria-pressed");

describe("classic music list", () => {
  it("shows the view chosen through shallow routing", async () => {
    renderPage();

    await fireEvent.click(screen.getByRole("button", { name: "Agenda" }));

    expect(String(page.shallow?.url)).toBe("http://localhost/classic/musics/jp?view=agenda");
    expect(pressed("Agenda")).toBe("true");
    await fireEvent.click(screen.getByRole("button", { name: "Grid" }));
    expect(page.shallow?.url.search).toBe("");
    expect(pressed("Grid")).toBe("true");
  });

  it("opens the saved view on a list URL without one", async () => {
    localStorage.setItem("music-list-grid-view-type", "agenda");
    renderPage();

    await vi.waitFor(() => expect(pressed("Agenda")).toBe("true"));
    expect(page.shallow?.url.search).toBe("?view=agenda");
  });

  it("removes only the music tag whose chip is removed", async () => {
    renderPage({ tags: ["idol", "street"] }, "?music_tag=idol&music_tag=street");

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Vivid BAD SQUAD" })
    );

    expect(goto).toHaveBeenLastCalledWith("/classic/musics/jp?music_tag=idol", { reset: false });
  });
});
