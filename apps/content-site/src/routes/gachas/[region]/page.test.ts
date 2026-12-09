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
  page: { url: new URL("http://localhost/gachas/jp"), data: {}, state: {}, shallow: null }
}));
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false, ongoingFirst: false })
}));

import { goto } from "$app/navigation";
import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
import GachasPage from "./+page.svelte";

type PageData = ComponentProps<typeof GachasPage>["data"];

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
  fetchMock = vi.fn(async () => new Response(JSON.stringify(emptyPage(40))));
  vi.stubGlobal("fetch", fetchMock);
  // jsdom has no dialog methods; removing the chip closes the (closed) filter dialog like Apply.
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

const renderLoadedPage = (ongoing: boolean, total: number | null) =>
  render(GachasPage, {
    data: {
      region: "jp",
      initialPage: Promise.resolve({ page: emptyPage(total), loadFailed: false }),
      initialQuery: { sortBy: "startAt", sortOrder: "desc", ongoing, spoiler: false },
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["common", "gacha", "error"]),
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData
  });

describe("gacha list active filters", () => {
  it("shows the count and the ongoing chip", async () => {
    renderLoadedPage(true, 1);

    expect(await screen.findByText("1 gacha")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove filter: Ongoing Gachas" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("hides the count when the API leaves the total out", async () => {
    renderLoadedPage(true, null);

    expect(
      await screen.findByRole("button", { name: "Remove filter: Ongoing Gachas" })
    ).toBeTruthy();
    expect(screen.queryByText(/gachas?$/)).toBeNull();
  });

  it("removing the ongoing chip reloads without it and updates the URL", async () => {
    renderLoadedPage(true, 1);

    await fireEvent.click(
      await screen.findByRole("button", { name: "Remove filter: Ongoing Gachas" })
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const params = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost").searchParams;
    expect(params.has("ongoing")).toBe(false);
    await waitFor(() => expect(goto).toHaveBeenCalled());
    expect(String(vi.mocked(goto).mock.calls.at(-1)?.[0])).not.toContain("ongoing");
    expect(await screen.findByText("40 gachas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Remove filter: / })).toBeNull();
  });
});
