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
vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}), beforeNavigate: vi.fn() }));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {},
    shallow: null
  }
}));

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
