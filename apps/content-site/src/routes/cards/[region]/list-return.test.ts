import { cleanup, render, screen } from "@testing-library/svelte";
import { tick, type ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";
import { clearListReturns } from "#lib/list-return.js";
import type { CardListItem } from "#lib/server/card-list.js";
import { navigationHarness } from "#lib/test/navigation-harness.js";

const kit = vi.hoisted(() => ({ url: new URL("http://localhost/cards/jp") }));
vi.mock("$app/navigation", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    goto: vi.fn(async () => {}),
    beforeNavigate: harness.beforeNavigate,
    afterNavigate: harness.afterNavigate
  };
});
vi.mock("$app/state", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    navigating: harness.navigating,
    page: {
      get url() {
        return kit.url;
      },
      data: {},
      state: {},
      shallow: null
    }
  };
});
vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ showSpoilerContent: false })
}));

import { getLocalI18nMessages } from "#lib/i18n/runtime.js";
import CardsPage from "./+page.svelte";

type PageData = ComponentProps<typeof CardsPage>["data"];

const card = (id: number): CardListItem => ({
  id: String(id),
  prefix: `Card ${id}`,
  assetBundleName: null,
  attr: null,
  rarityType: null,
  characterId: null,
  characterName: null,
  unit: null,
  supportUnit: null,
  skillKey: null,
  cardSupplyType: null,
  initialSpecialTrainingStatus: null,
  releaseAt: null,
  archivePublishedAt: null,
  seq: null
});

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

const pageData = (initialPage: Promise<unknown>, query: Partial<typeof baseQuery> = {}) =>
  ({
    region: "jp",
    initialPage,
    initialQuery: { ...baseQuery, ...query },
    filterMeta: Promise.resolve({ unit: [], character: [], skill: [], type: [] }),
    uiLocale: "en",
    i18nMessages: getLocalI18nMessages(["common", "card", "event", "error"]),
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false
  }) as unknown as PageData;

const loadedPage = (ids: number[], page: number, hasNext: boolean) =>
  Promise.resolve({
    page: {
      items: ids.map(card),
      pagination: { page, pageSize: 24, hasNext, total: 60, totalPages: 3 }
    },
    loadFailed: false
  });

const cardLinks = (): string[] =>
  [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/card/jp/"]')].map(
    (link) => link.getAttribute("href") ?? ""
  );

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("scrollBy", vi.fn());
  fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationHarness.reset();
  clearListReturns();
  window.localStorage.clear();
  kit.url = new URL("http://localhost/cards/jp");
});

/** Opens the list with sort by ID and two loaded pages, then follows card 3's link. */
const visitAndLeave = async (): Promise<void> => {
  kit.url = new URL("http://localhost/cards/jp?sort_by=id&sort_order=asc&spoiler=false");
  render(CardsPage, {
    data: pageData(loadedPage([1, 2, 3], 2, true), { sortBy: "id", sortOrder: "asc" })
  });
  await screen.findByRole("link", { name: /Card 3/ });
  navigationHarness.leave("/card/jp/3");
  cleanup();
  navigationHarness.reset();
};

describe("returning to the card list", () => {
  it("shows the kept items, sort, and pages at once on Back, without reloading", async () => {
    await visitAndLeave();

    navigationHarness.begin(
      "popstate",
      "/cards/jp?sort_by=id&sort_order=asc&spoiler=false",
      "/card/jp/3"
    );
    // The server answers for the address the entry was first loaded with; it never resolves.
    render(CardsPage, { data: pageData(new Promise(() => {})) });
    await tick();

    expect(cardLinks()).toEqual(["/card/jp/1", "/card/jp/2", "/card/jp/3"]);
    expect(screen.queryByRole("status", { name: /Loading/ })).toBeNull();
    expect(screen.getByText("60 cards")).toBeTruthy();
    // The kept sort is shown, not the default one from the server data.
    expect(
      screen.getByRole("button", { name: /^Sort by ID/ }).classList.contains("btn-primary")
    ).toBe(true);

    navigationHarness.finish();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts afresh when the list is opened by a link", async () => {
    await visitAndLeave();

    navigationHarness.begin(
      "link",
      "/cards/jp?sort_by=id&sort_order=asc&spoiler=false",
      "/card/jp/3"
    );
    render(CardsPage, { data: pageData(new Promise(() => {})) });
    await tick();

    expect(cardLinks()).toEqual([]);
    expect(screen.getByRole("status", { name: "Loading cards..." })).toBeTruthy();
  });

  it("starts afresh when Back leads to a different query", async () => {
    await visitAndLeave();

    navigationHarness.begin("popstate", "/cards/jp?sort_by=releaseAt", "/card/jp/3");
    render(CardsPage, { data: pageData(new Promise(() => {})) });
    await tick();

    expect(cardLinks()).toEqual([]);
  });

  it("keeps nothing while the first page is still loading", async () => {
    render(CardsPage, { data: pageData(new Promise(() => {})) });
    navigationHarness.leave("/card/jp/3");
    cleanup();
    navigationHarness.reset();

    navigationHarness.begin("popstate", "/cards/jp", "/card/jp/3");
    render(CardsPage, { data: pageData(new Promise(() => {})) });
    await tick();

    expect(cardLinks()).toEqual([]);
  });
});
