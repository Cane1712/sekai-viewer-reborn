import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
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

const messages: Record<string, string> = {
  musicListListLoading: "Loading songs...",
  musicListLoadFailed: "Failed to load songs.",
  musicListRegionDataNotReady: "Region availability is not ready yet.",
  musicListRegionLimitedOnlyLabel: "Region-exclusive songs only",
  listOpenFilters: "Filters",
  "filterGuide.openLabel": "Guide"
};

const emptyPage = {
  items: [],
  pagination: { page: 1, pageSize: 24, hasNext: false, total: 0, totalPages: 1 }
};

const renderPage = (region: string, initialPage: Promise<unknown>) =>
  render(MusicsPage, {
    data: {
      region,
      initialPage,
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
        regionLimited: false,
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

// The first page never resolves, so the list stays on its loading placeholders.
const renderLoadingPage = () => renderPage("jp", new Promise(() => {}));

// A saved region-exclusive filter makes the page reload its first page through the data endpoint.
const renderWithSavedRegionLimitedFilter = (region: string, response: Response) => {
  const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async () => response);
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.setItem(
    `content-site:music-list-filters:${region}`,
    JSON.stringify({ regionLimited: true, name: "song" })
  );
  renderPage(region, Promise.resolve({ page: emptyPage, loadFailed: false }));
  return fetchMock;
};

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

describe("region-exclusive filter", () => {
  it("shows the not-ready answer as a warning", async () => {
    const fetchMock = renderWithSavedRegionLimitedFilter(
      "en",
      Response.json({ error: true, code: "REGION_DATA_NOT_READY" }, { status: 503 })
    );

    const alert = await screen.findByText("Region availability is not ready yet.");
    expect(alert.className).toContain("alert-warning");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("regionLimited=true");
  });

  it.each([
    ["another 503", Response.json({ error: true }, { status: 503 })],
    ["an unparsable 503", new Response("Service Unavailable", { status: 503 })],
    ["a 500", Response.json({ error: true }, { status: 500 })]
  ])("shows %s as a load failure", async (_label, response) => {
    renderWithSavedRegionLimitedFilter("en", response);

    const alert = await screen.findByText("Failed to load songs.");
    expect(alert.className).toContain("alert-error");
  });

  it("offers the filter outside JP only", () => {
    renderLoadingPage();
    expect(screen.queryByText("Region-exclusive songs only")).toBeNull();
    cleanup();

    renderPage("en", new Promise(() => {}));
    expect(screen.getByText("Region-exclusive songs only")).toBeTruthy();
  });

  it("ignores a saved region-exclusive filter on JP", async () => {
    const fetchMock = renderWithSavedRegionLimitedFilter(
      "jp",
      Response.json(emptyPage, { status: 200 })
    );

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain("regionLimited");
  });
});

describe("song list filters", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    // jsdom has no modal dialogs or scrolling; mirror the native open state.
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      }
    });
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value() {}
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  });

  it("opens the filters without a guide prompt, and Guide starts the tour", async () => {
    const { container } = renderLoadingPage();

    await fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    const openDialogs = [...container.ownerDocument.querySelectorAll("dialog")].filter(
      (dialog) => dialog.open
    );
    expect(openDialogs).toHaveLength(1);
    const filters = openDialogs[0]!;
    expect(filters.getAttribute("aria-labelledby")).toBe("list-filters-title");

    await fireEvent.click(within(filters).getByRole("button", { name: "Guide" }));
    const tour =
      container.ownerDocument.querySelector<HTMLDialogElement>("dialog.onboarding-tour")!;
    await waitFor(() => expect(tour.open).toBe(true));
    expect(within(tour).getByRole("heading").textContent).toBe("filterGuide.steps.name.title");
    expect(filters.open).toBe(true);
  });
});
