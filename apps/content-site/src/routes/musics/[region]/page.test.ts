import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";
import {
  MUSIC_LIST_AGENDA_GRID_CLASS,
  MUSIC_LIST_AGENDA_ROW_CLASS,
  MUSIC_LIST_GRID_CLASS
} from "#lib/styles/music-list.js";

vi.mock("$app/navigation", () => ({
  goto: vi.fn(async () => {}),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("$app/state", () => ({
  navigating: { type: null, to: null },
  page: { url: new URL("http://localhost/musics/jp"), data: {}, state: {}, shallow: null }
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

import { goto } from "$app/navigation";
import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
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

describe("song list active filters", () => {
  const baseQuery = {
    sortBy: "publishedAt",
    sortOrder: "desc",
    name: "",
    categories: [] as string[],
    composer: "",
    arranger: "",
    lyricist: "",
    vocalCharacter: [] as string[],
    tags: [] as string[],
    hasAppend: false,
    regionLimited: false,
    level: "",
    spoiler: false
  };
  const pageWith = (items: unknown[], total: number, hasNext = false) => ({
    items,
    pagination: { page: 1, pageSize: 24, hasNext, total, totalPages: hasNext ? 2 : 1 }
  });
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(JSON.stringify(pageWith([], 3))));
    vi.stubGlobal("fetch", fetchMock);
    // A list with more pages watches its load-more sentinel; jsdom has no observer.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      }
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  const renderLoadedPage = (
    region: string,
    query: Partial<typeof baseQuery>,
    page = pageWith([], 27)
  ) =>
    render(MusicsPage, {
      data: {
        region,
        initialPage: Promise.resolve({ page, loadFailed: false }),
        initialQuery: { ...baseQuery, ...query },
        unitProfiles: Promise.resolve({ idol: "MORE MORE JUMP!" }),
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(["common", "music", "error"]),
        preferredRegion: region,
        globalNotices: [],
        siteVersion: "test",
        sidebarCollapsed: false
      } as unknown as PageData
    });

  const chipNames = (): (string | null)[] =>
    screen.getAllByRole("button", { name: /^Remove filter: / }).map((b) => b.ariaLabel);

  it("shows the song count with the region-exclusive chip as Exclusive", async () => {
    renderLoadedPage("en", { regionLimited: true });

    expect(await screen.findByText("27 songs")).toBeTruthy();
    expect(chipNames()).toEqual(["Remove filter: Exclusive"]);
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("labels text filters with their field and units with the unit name", async () => {
    renderLoadedPage("jp", { tags: ["idol"], composer: "kz", hasAppend: true });

    await waitFor(() =>
      expect(chipNames()).toEqual([
        "Remove filter: MORE MORE JUMP!",
        "Remove filter: Song has append difficulty",
        "Remove filter: Composer: kz"
      ])
    );
  });

  it("hides the count while hidden spoiler songs make the total unreliable", async () => {
    const futureSong = { id: "999", title: "Soon", publishedAt: Date.now() + 86_400_000 };
    renderLoadedPage("jp", { name: "soon" }, pageWith([futureSong], 30, true));

    expect(
      await screen.findByRole("button", { name: "Remove filter: Song Title: soon" })
    ).toBeTruthy();
    expect(screen.queryByText(/songs$/)).toBeNull();
  });

  it("leaves the count out when the API gave no total", async () => {
    const page = pageWith([], 24, true);
    renderLoadedPage("jp", { name: "soon" }, {
      ...page,
      pagination: { ...page.pagination, totalMissing: true }
    } as typeof page);

    expect(
      await screen.findByRole("button", { name: "Remove filter: Song Title: soon" })
    ).toBeTruthy();
    expect(screen.queryByText(/songs$/)).toBeNull();
  });

  it("writes canonical parameters after removing a filter read from legacy ones", async () => {
    // The loader maps `vocal_unit` and `level` to the tags and play level it reads.
    renderLoadedPage("jp", { tags: ["idol", "street"], level: "30" });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: MORE MORE JUMP!" })
    );

    await waitFor(() => expect(goto).toHaveBeenCalled());
    const url = new URL(String(vi.mocked(goto).mock.calls.at(-1)?.[0]), "http://localhost");
    expect(url.searchParams.getAll("music_tag")).toEqual(["street"]);
    expect(url.searchParams.get("playLevel")).toBe("30");
    expect(url.searchParams.has("vocal_unit")).toBe(false);
    expect(url.searchParams.has("level")).toBe(false);
  });

  it("removing a chip reloads the first page without it and updates the URL", async () => {
    renderLoadedPage("en", { regionLimited: true, categories: ["mv"] });

    await fireEvent.click(await screen.findByRole("button", { name: "Remove filter: Exclusive" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.has("regionLimited")).toBe(false);
    expect(params.getAll("category")).toEqual(["mv"]);
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(String(vi.mocked(goto).mock.calls.at(-1)?.[0])).not.toContain("regionLimited");
    expect(await screen.findByText("3 songs")).toBeTruthy();
  });

  it("Clear all removes every filter", async () => {
    renderLoadedPage("en", { regionLimited: true, categories: ["mv"] });

    await fireEvent.click(await screen.findByRole("button", { name: "Clear all" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.has("regionLimited")).toBe(false);
    expect(params.getAll("category")).toEqual([]);
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /^Remove filter: / })).toHaveLength(0)
    );
  });
});
