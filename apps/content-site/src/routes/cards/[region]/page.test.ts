import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";
import {
  CARD_LIST_AGENDA_COPY_CLASS,
  CARD_LIST_AGENDA_ROW_CLASS,
  CARD_LIST_COMFY_BODY_CLASS,
  CARD_LIST_COMFY_THUMBS_CLASS
} from "#lib/styles/card-list.js";

const kit = vi.hoisted(() => ({ url: new URL("http://localhost/cards/jp") }));
vi.mock("$app/navigation", () => ({
  goto: vi.fn(async () => {}),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));
vi.mock("$app/state", () => ({
  navigating: { type: null, to: null },
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {},
    shallow: null
  }
}));

import { goto } from "$app/navigation";
import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
import CardsPage from "./+page.svelte";

type PageData = ComponentProps<typeof CardsPage>["data"];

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
  kit.url = new URL("http://localhost/cards/jp");
});

const messages: Record<string, string> = {
  cardListLoading: "Loading cards...",
  listOpenFilters: "Filters",
  "filterGuide.openLabel": "Guide"
};

// The first page never resolves, so the list stays on its loading placeholders.
const renderLoadingPage = (search: string) => {
  kit.url = new URL(`http://localhost/cards/jp${search}`);
  return render(CardsPage, {
    data: {
      region: "jp",
      initialPage: new Promise(() => {}),
      initialQuery: {
        sortBy: "releaseAt",
        sortOrder: "desc",
        name: "",
        unit: [],
        character: [],
        skill: [],
        type: [],
        attr: [],
        rarity: [],
        supportUnit: [],
        has3dmvCutIn: false,
        spoiler: false
      },
      filterMeta: new Promise(() => {}),
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData
  });
};

const loadingRegion = (): HTMLElement => screen.getByRole("status", { name: "Loading cards..." });

describe("card list loading placeholders", () => {
  it("draws agenda rows with the loaded agenda layout", () => {
    renderLoadingPage("?view=agenda");

    const placeholders = loadingRegion().querySelectorAll(":scope > .archive-card-skeleton");
    expect(placeholders).toHaveLength(12);
    const first = placeholders[0];
    expect(first.getAttribute("aria-hidden")).toBe("true");
    expect(first.querySelector(`:scope > div`)?.getAttribute("class")).toBe(
      CARD_LIST_AGENDA_ROW_CLASS
    );
    const copy = first.querySelector(`:scope > div > div:last-child`);
    expect(copy?.getAttribute("class")).toBe(CARD_LIST_AGENDA_COPY_CLASS);
    // Two square thumbnails beside the copy.
    expect(first.querySelectorAll(".skeleton.aspect-square")).toHaveLength(2);
  });

  it("draws comfy tiles with the loaded comfy layout", () => {
    renderLoadingPage("?view=comfy");

    const first = loadingRegion().querySelector(":scope > .archive-card-skeleton");
    const body = first?.querySelector(":scope > div");
    expect(body?.getAttribute("class")).toBe(CARD_LIST_COMFY_BODY_CLASS);
    expect(body?.querySelector(":scope > div")?.getAttribute("class")).toBe(
      CARD_LIST_COMFY_THUMBS_CLASS
    );
    expect(first?.querySelectorAll(".skeleton.aspect-square")).toHaveLength(2);
  });

  it("draws 16:9 grid tiles by default", () => {
    renderLoadingPage("");

    const first = loadingRegion().querySelector(":scope > .archive-card-skeleton");
    expect(first?.querySelector(".skeleton.aspect-video")).toBeTruthy();
    expect(first?.querySelector(".aspect-square")).toBeNull();
  });
});

describe("card list filters", () => {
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

  it("opens the filters directly on first use, with the guide one button away", async () => {
    const { container } = renderLoadingPage("");

    await fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    const openDialogs = [...container.ownerDocument.querySelectorAll("dialog")].filter(
      (dialog) => dialog.open
    );
    expect(openDialogs).toHaveLength(1);
    const filters = openDialogs[0]!;
    expect(filters.getAttribute("aria-labelledby")).toBe("list-filters-title");
    expect(window.localStorage.length).toBe(0);

    await fireEvent.click(within(filters).getByRole("button", { name: "Guide" }));
    const tour =
      container.ownerDocument.querySelector<HTMLDialogElement>("dialog.onboarding-tour")!;
    await waitFor(() => expect(tour.open).toBe(true));
    expect(within(tour).getByRole("heading").textContent).toBe("filterGuide.steps.name.title");
    expect(filters.open).toBe(true);
  });

  it("hides the Guide button when the dialog has no guide targets", async () => {
    const { container } = renderLoadingPage("");
    const filters = container.ownerDocument.querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="list-filters-title"]'
    )!;
    filters.querySelectorAll("[data-filter-guide]").forEach((target) => target.remove());

    await fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    expect(filters.open).toBe(true);
    expect(within(filters).queryByRole("button", { name: "Guide" })).toBeNull();
  });
});

describe("card list active filters", () => {
  const baseQuery = {
    sortBy: "releaseAt",
    sortOrder: "desc",
    name: "",
    unit: [] as string[],
    character: [] as string[],
    skill: [] as string[],
    type: [] as string[],
    attr: [] as string[],
    rarity: [] as string[],
    supportUnit: [] as string[],
    has3dmvCutIn: false,
    spoiler: false
  };
  const emptyPage = (total: number | null) => ({
    items: [],
    pagination: { page: 1, pageSize: 24, hasNext: false, total, totalPages: 1 }
  });
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.mocked(goto).mockClear();
    fetchMock = vi.fn(async () => new Response(JSON.stringify(emptyPage(4))));
    vi.stubGlobal("fetch", fetchMock);
    // jsdom has no dialog methods; Clear all closes the (closed) filter dialog like Apply.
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

  const pageData = (query: Partial<typeof baseQuery>, initialPage: Promise<unknown>): PageData =>
    ({
      region: "jp",
      initialPage,
      initialQuery: { ...baseQuery, ...query },
      filterMeta: Promise.resolve({
        unit: [
          { value: "piapro", label: "Virtual Singer" },
          { value: "idol", label: "MORE MORE JUMP!" }
        ],
        character: [{ value: "21", label: "Hatsune Miku" }],
        skill: [],
        type: []
      }),
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["common", "card", "event", "error"]),
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    }) as unknown as PageData;

  const renderLoadedPage = (query: Partial<typeof baseQuery>, total: number | null = 12) =>
    render(CardsPage, {
      data: {
        region: "jp",
        initialPage: Promise.resolve({ page: emptyPage(total), loadFailed: false }),
        initialQuery: { ...baseQuery, ...query },
        filterMeta: Promise.resolve({
          unit: [
            { value: "piapro", label: "Virtual Singer" },
            { value: "idol", label: "MORE MORE JUMP!" }
          ],
          character: [{ value: "21", label: "Hatsune Miku" }],
          skill: [],
          type: []
        }),
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(["common", "card", "event", "error"]),
        preferredRegion: "jp",
        globalNotices: [],
        siteVersion: "test",
        sidebarCollapsed: false
      } as unknown as PageData
    });

  const requestedParams = (): URLSearchParams =>
    new URL(String(fetchMock.mock.calls.at(-1)?.[0]), "http://localhost").searchParams;

  it("shows the count and one chip per applied filter value", async () => {
    renderLoadedPage({
      name: "miku",
      unit: ["piapro"],
      supportUnit: ["light_sound"],
      character: ["21"],
      attr: ["cute"],
      rarity: ["rarity_4"],
      has3dmvCutIn: true
    });

    expect(await screen.findByText("12 cards")).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /^Remove filter: / }).map((b) => b.ariaLabel)
      ).toEqual([
        "Remove filter: Card Name: miku",
        "Remove filter: Virtual Singer",
        "Remove filter: Support Unit: Light Sound",
        "Remove filter: Hatsune Miku",
        "Remove filter: Cute",
        "Remove filter: 4*",
        "Remove filter: 3DMV Cut-In"
      ])
    );
    expect(screen.getByRole("button", { name: "Clear all" })).toBeTruthy();
  });

  it("hides the count when the API leaves the total out", async () => {
    renderLoadedPage({ attr: ["cute"] }, null);

    expect(await screen.findByRole("button", { name: "Remove filter: Cute" })).toBeTruthy();
    expect(screen.queryByText(/cards$/)).toBeNull();
  });

  it("removing Virtual Singer also drops the support unit, then reloads like Apply", async () => {
    renderLoadedPage({ unit: ["piapro", "idol"], supportUnit: ["light_sound"] });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Virtual Singer" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = requestedParams();
    expect(params.getAll("unit")).toEqual(["idol"]);
    expect(params.getAll("support_unit")).toEqual([]);
    await waitFor(() => expect(goto).toHaveBeenCalled());
    const url = String(vi.mocked(goto).mock.calls.at(-1)?.[0]);
    expect(url).toContain("unit=idol");
    expect(url).not.toContain("support_unit");
    const stored = JSON.parse(window.localStorage.getItem("content-site:card-list-filters:jp")!);
    expect(stored).toMatchObject({ unit: ["idol"], supportUnit: [] });
    expect(await screen.findByText("4 cards")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove filter: Support Unit: Light Sound" })
    ).toBeNull();
  });

  it("Clear all resets every filter and reloads once", async () => {
    renderLoadedPage({ name: "miku", rarity: ["rarity_4"] });

    await fireEvent.click(await screen.findByRole("button", { name: "Clear all" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = requestedParams();
    expect(params.has("name")).toBe(false);
    expect(params.getAll("rarity")).toEqual([]);
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /^Remove filter: / })).toHaveLength(0)
    );
  });

  const chipNames = (): (string | null)[] =>
    screen.getAllByRole("button", { name: /^Remove filter: / }).map((b) => b.ariaLabel);

  it("moves focus past the support unit that went with Virtual Singer", async () => {
    renderLoadedPage({ unit: ["piapro"], supportUnit: ["light_sound"], character: ["21"] });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Virtual Singer" })
    );

    await waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove filter: Hatsune Miku")
    );
  });

  it("copies a removal into the dialog's draft", async () => {
    const { container } = renderLoadedPage({ name: "miku", rarity: ["rarity_4"] });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Card Name: miku" })
    );

    const dialog = container.ownerDocument.querySelector("dialog")!;
    const nameInput = dialog.querySelector<HTMLInputElement>('[data-filter-guide="name"] input')!;
    expect(nameInput.value).toBe("");
    const rarity = within(dialog).getByRole("checkbox", {
      name: "4*",
      hidden: true
    }) as HTMLInputElement;
    expect(rarity.checked).toBe(true);
  });

  it("disables the chips while a removal is loading, so a second click does nothing", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    renderLoadedPage({ name: "miku", rarity: ["rarity_4"] });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Card Name: miku" })
    );

    const rarity = await screen.findByRole("button", { name: "Remove filter: 4*" });
    await waitFor(() => expect(rarity.getAttribute("aria-disabled")).toBe("true"));
    await fireEvent.click(rarity);
    await fireEvent.click(screen.getByRole("button", { name: /^Remove filter: / }));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("disables the chips during a later navigation's first load", async () => {
    const { container, rerender } = renderLoadedPage({ name: "miku", rarity: ["rarity_4"] });
    await screen.findByText("12 cards");

    // A client navigation streams a new first page; the applied filters stay meanwhile.
    await rerender({
      data: pageData({ name: "miku", rarity: ["rarity_4"] }, new Promise(() => {}))
    });

    const chip = await screen.findByRole("button", { name: "Remove filter: 4*" });
    await waitFor(() => expect(chip.getAttribute("aria-disabled")).toBe("true"));
    await fireEvent.click(chip);
    await fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("status", { name: "Loading cards..." })).toBeTruthy();
    // The count keeps its row as a placeholder.
    expect(container.querySelector(".min-h-11 > .skeleton")).toBeTruthy();
  });

  it("removes a filter restored from saved filters when the URL has none", async () => {
    window.localStorage.setItem(
      "content-site:card-list-filters:jp",
      JSON.stringify({ unit: ["idol"], rarity: ["rarity_4"] })
    );
    renderLoadedPage({});

    // The saved filters reload the first page once.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await fireEvent.click(await screen.findByRole("button", { name: "Remove filter: 4*" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const params = requestedParams();
    expect(params.getAll("unit")).toEqual(["idol"]);
    expect(params.getAll("rarity")).toEqual([]);
    expect(
      JSON.parse(window.localStorage.getItem("content-site:card-list-filters:jp")!)
    ).toMatchObject({ unit: ["idol"], rarity: [] });
    expect(chipNames()).toEqual(["Remove filter: MORE MORE JUMP!"]);
  });

  it("ignores a support unit from the URL without Virtual Singer", async () => {
    renderLoadedPage({ supportUnit: ["light_sound"] });

    expect(await screen.findByText("12 cards")).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: /^Remove filter: / })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Open Filters" }).className).not.toContain(
      "btn-primary"
    );
  });
});
