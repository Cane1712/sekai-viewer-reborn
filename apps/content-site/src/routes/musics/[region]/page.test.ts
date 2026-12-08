import { cleanup, render, screen } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";
import {
  MUSIC_LIST_AGENDA_GRID_CLASS,
  MUSIC_LIST_AGENDA_ROW_CLASS,
  MUSIC_LIST_GRID_CLASS
} from "#lib/styles/music-list.js";

vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}), beforeNavigate: vi.fn() }));
vi.mock("$app/state", () => ({
  page: { url: new URL("http://localhost/musics/jp"), data: {}, state: {}, shallow: null }
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

import MusicsPage from "./+page.svelte";

type PageData = ComponentProps<typeof MusicsPage>["data"];

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const messages: Record<string, string> = { musicListListLoading: "Loading songs..." };

// The first page never resolves, so the list stays on its loading placeholders.
const renderLoadingPage = () =>
  render(MusicsPage, {
    data: {
      region: "jp",
      initialPage: new Promise(() => {}),
      initialQuery: {
        sortBy: "publishedAt",
        sortOrder: "desc",
        name: "",
        categories: [],
        composer: "",
        arranger: "",
        lyricist: "",
        vocalCharacter: [],
        tags: [],
        hasAppend: false,
        level: "",
        spoiler: false
      },
      filterMeta: {
        categories: [],
        composers: [],
        arrangers: [],
        lyricists: [],
        vocalCharacters: [],
        tags: [],
        difficulties: [],
        levels: []
      },
      unitProfiles: new Promise(() => {}),
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData
  });

const loadingRegion = (): HTMLElement => screen.getByRole("status", { name: "Loading songs..." });

describe("song list loading placeholders", () => {
  it("draws agenda rows on the agenda grid when agenda view is saved", async () => {
    window.localStorage.setItem("content-site:music-list-view-mode", "agenda");
    renderLoadingPage();

    await vi.waitFor(() => {
      expect(loadingRegion().className).toBe(
        `archive-results-field ${MUSIC_LIST_AGENDA_GRID_CLASS}`
      );
    });
    const placeholders = loadingRegion().querySelectorAll(":scope > .archive-card-skeleton");
    expect(placeholders).toHaveLength(12);
    const row = placeholders[0].querySelector(":scope > div");
    expect(row?.getAttribute("class")).toBe(MUSIC_LIST_AGENDA_ROW_CLASS);
    expect(row?.querySelector(":scope > .skeleton.aspect-square")).toBeTruthy();
  });

  it("draws jacket tiles on the grid by default", () => {
    renderLoadingPage();

    expect(loadingRegion().className).toBe(`archive-results-field ${MUSIC_LIST_GRID_CLASS}`);
    const first = loadingRegion().querySelector(":scope > .archive-card-skeleton");
    expect(first?.querySelector(":scope > .skeleton.aspect-square.w-full")).toBeTruthy();
    expect(first?.querySelector(`[class="${MUSIC_LIST_AGENDA_ROW_CLASS}"]`)).toBeNull();
  });
});
