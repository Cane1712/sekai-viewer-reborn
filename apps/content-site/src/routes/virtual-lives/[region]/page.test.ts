import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";

vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}), beforeNavigate: vi.fn() }));
vi.mock("$app/state", () => ({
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
