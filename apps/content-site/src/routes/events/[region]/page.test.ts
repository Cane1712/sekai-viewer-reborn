import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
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
  page: { url: new URL("http://localhost/events/jp"), data: {}, state: {}, shallow: null }
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false, ongoingFirst: false })
}));

import { goto } from "$app/navigation";
import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
import EventsPage from "./+page.svelte";

type PageData = ComponentProps<typeof EventsPage>["data"];

const emptyPage = (total: number | null) => ({
  items: [],
  pagination: { page: 1, pageSize: 24, hasNext: false, total, totalPages: 1 }
});
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  fetchMock = vi.fn(async () => new Response(JSON.stringify(emptyPage(2))));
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
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(goto).mockClear();
  window.localStorage.clear();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

const renderLoadedPage = (
  query: { name?: string; eventType?: string[]; unit?: string[] },
  total: number | null = 9
) =>
  render(EventsPage, {
    data: {
      region: "jp",
      initialPage: Promise.resolve({ page: emptyPage(total), loadFailed: false }),
      initialQuery: {
        sortBy: "startAt",
        sortOrder: "desc",
        name: query.name ?? "",
        eventType: query.eventType ?? [],
        unit: query.unit ?? []
      },
      unitProfiles: Promise.resolve({ idol: "MORE MORE JUMP!" }),
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["common", "event", "error"]),
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData
  });

const chipNames = (): (string | null)[] =>
  screen.getAllByRole("button", { name: /^Remove filter: / }).map((b) => b.ariaLabel);

describe("event list active filters", () => {
  it("shows the count and the applied name, type, and unit chips", async () => {
    renderLoadedPage({ name: "wonder", eventType: ["marathon"], unit: ["idol", "mixed"] });

    expect(await screen.findByText("9 events")).toBeTruthy();
    await waitFor(() =>
      expect(chipNames()).toEqual([
        "Remove filter: Event Name: wonder",
        "Remove filter: Marathon",
        "Remove filter: MORE MORE JUMP!",
        "Remove filter: Mixed"
      ])
    );
  });

  it("hides the count when the API leaves the total out, and the bar without filters", async () => {
    const { container } = renderLoadedPage({}, null);

    // The empty list has loaded; neither a count nor a chip row is rendered.
    expect(await screen.findByText("No events found.")).toBeTruthy();
    expect(screen.queryByText(/events$/)).toBeNull();
    expect(container.querySelector(".tabular-nums")).toBeNull();
  });

  it("removing a chip reloads, saves, and updates the URL like Apply", async () => {
    renderLoadedPage({ eventType: ["marathon"], unit: ["idol"] });

    await fireEvent.click(await screen.findByRole("button", { name: "Remove filter: Marathon" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.getAll("event_type")).toEqual([]);
    expect(params.getAll("unit")).toEqual(["idol"]);
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(String(vi.mocked(goto).mock.calls.at(-1)?.[0])).toContain("unit=idol");
    expect(
      JSON.parse(window.localStorage.getItem("content-site:event-list-filters:jp")!)
    ).toMatchObject({ eventType: [], unit: ["idol"] });
    expect(await screen.findByText("2 events")).toBeTruthy();
  });

  it("Clear all removes every filter", async () => {
    renderLoadedPage({ name: "wonder", unit: ["idol"] });

    await fireEvent.click(await screen.findByRole("button", { name: "Clear all" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.has("name")).toBe(false);
    expect(params.getAll("unit")).toEqual([]);
  });
});
