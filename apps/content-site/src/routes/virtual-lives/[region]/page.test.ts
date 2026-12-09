import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";

vi.mock("$app/navigation", () => ({
  goto: vi.fn(async () => {}),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn()
}));
vi.mock("$app/state", () => ({
  navigating: { type: null, to: null },
  page: {
    url: new URL("http://localhost/virtual-lives/jp"),
    data: {},
    state: {},
    shallow: null
  }
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

import { goto } from "$app/navigation";
import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
import VirtualLivesPage from "./+page.svelte";

type PageData = ComponentProps<typeof VirtualLivesPage>["data"];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

// The first page never resolves, so the list stays on its loading state.
const renderLoadingPage = () =>
  render(VirtualLivesPage, {
    data: {
      region: "jp",
      initialPage: new Promise(() => {}),
      initialQuery: {
        sortBy: "startAt",
        sortOrder: "desc",
        name: "",
        id: "",
        virtualLiveType: []
      },
      uiLocale: "en",
      i18nMessages: { listOpenFilters: "Filters", "filterGuide.openLabel": "Guide" },
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData
  });

describe("virtual live list filters", () => {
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

describe("virtual live list active filters", () => {
  const emptyPage = (total: number | null) => ({
    items: [],
    pagination: { page: 1, pageSize: 24, hasNext: false, total, totalPages: 1 }
  });
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(JSON.stringify(emptyPage(5))));
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      }
    });
  });
  afterEach(() => {
    vi.mocked(goto).mockClear();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  const renderLoadedPage = (
    query: { name?: string; id?: string; virtualLiveType?: string[] },
    total: number | null = 14
  ) =>
    render(VirtualLivesPage, {
      data: {
        region: "jp",
        initialPage: Promise.resolve({ page: emptyPage(total), loadFailed: false }),
        initialQuery: {
          sortBy: "startAt",
          sortOrder: "desc",
          name: query.name ?? "",
          id: query.id ?? "",
          virtualLiveType: query.virtualLiveType ?? []
        },
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(["common", "virtual-live", "music", "error"]),
        preferredRegion: "jp",
        globalNotices: [],
        siteVersion: "test",
        sidebarCollapsed: false
      } as unknown as PageData
    });

  it("shows the count with the name, ID, and type chips", async () => {
    renderLoadedPage({ name: "miku", id: "12", virtualLiveType: ["beginner"] });

    expect(await screen.findByText("14 virtual lives")).toBeTruthy();
    const names = screen
      .getAllByRole("button", { name: /^Remove filter: / })
      .map((button) => button.ariaLabel);
    expect(names.slice(0, 2)).toEqual([
      "Remove filter: Virtual Live Name: miku",
      "Remove filter: Virtual Live ID: 12"
    ]);
    expect(names).toHaveLength(3);
  });

  it("hides the count when the API leaves the total out", async () => {
    renderLoadedPage({ name: "miku" }, null);

    expect(
      await screen.findByRole("button", { name: "Remove filter: Virtual Live Name: miku" })
    ).toBeTruthy();
    expect(screen.queryByText(/virtual lives?$/)).toBeNull();
  });

  it("removing a chip reloads without it and updates the URL; Clear all clears the rest", async () => {
    renderLoadedPage({ name: "miku", id: "12", virtualLiveType: ["beginner"] });

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Virtual Live ID: 12" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    let params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.has("id")).toBe(false);
    expect(params.get("name")).toBe("miku");
    expect(params.getAll("virtual_live_type")).toEqual(["beginner"]);
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(String(vi.mocked(goto).mock.calls.at(-1)?.[0])).not.toContain("id=");
    expect(await screen.findByText("5 virtual lives")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "Clear all" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    params = new URL(String(fetchMock.mock.calls[1]?.[0]), "http://localhost").searchParams;
    expect(params.has("name")).toBe(false);
    expect(params.getAll("virtual_live_type")).toEqual([]);
  });

  it("shows a count placeholder and disabled chips while a removal reloads the list", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const { container } = renderLoadedPage({ name: "miku", id: "12" });
    expect(await screen.findByText("14 virtual lives")).toBeTruthy();

    await fireEvent.click(
      screen.getByRole("button", { name: "Remove filter: Virtual Live ID: 12" })
    );

    await waitFor(() => expect(screen.queryByText("14 virtual lives")).toBeNull());
    expect(container.querySelector(".min-h-11 > .skeleton")).toBeTruthy();
    const chip = screen.getByRole("button", { name: "Remove filter: Virtual Live Name: miku" });
    expect(chip.getAttribute("aria-disabled")).toBe("true");
    await fireEvent.click(chip);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
