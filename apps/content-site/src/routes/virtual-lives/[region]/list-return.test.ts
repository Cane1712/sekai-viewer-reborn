import { cleanup, render, screen } from "@testing-library/svelte";
import { tick, type ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VirtualLiveListItem } from "#lib/domain/virtual-live.js";
import "#lib/icons/mdi.js";
import { clearListReturns } from "#lib/list-return.js";
import { navigationHarness } from "#lib/test/navigation-harness.js";

const kit = vi.hoisted(() => ({
  url: new URL("http://localhost/virtual-lives/jp"),
  settings: { showSpoilerContent: false, ongoingFirst: false }
}));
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
  getContentDisplaySettings: () => kit.settings
}));

import VirtualLivesPage from "./+page.svelte";

type PageData = ComponentProps<typeof VirtualLivesPage>["data"];

const live = (id: string, status: VirtualLiveListItem["status"] = "ended") =>
  ({
    id,
    name: `Live ${id}`,
    virtualLiveType: "normal",
    assetBundleName: null,
    groupAssetBundleName: null,
    startAt: null,
    endAt: null,
    status
  }) satisfies VirtualLiveListItem;

const pageData = (region: string, items: VirtualLiveListItem[]) =>
  ({
    region,
    initialPage: Promise.resolve({
      page: { items, pagination: { page: 1, pageSize: 24, hasNext: true, total: 50 } },
      loadFailed: false
    }),
    initialQuery: { sortBy: "startAt", sortOrder: "desc", name: "", id: "", virtualLiveType: [] },
    uiLocale: "en",
    i18nMessages: {},
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false
  }) as unknown as PageData;

const liveLinks = (region: string): string[] =>
  [...document.querySelectorAll<HTMLAnchorElement>(`a[href^="/virtual-live/${region}/"]`)].map(
    (link) => link.getAttribute("href") ?? ""
  );

beforeEach(() => {
  vi.stubGlobal("scrollBy", vi.fn());
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 500 }))
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationHarness.reset();
  clearListReturns();
  kit.url = new URL("http://localhost/virtual-lives/jp");
});

describe("returning to the virtual live list", () => {
  it("still follows a region change after showing the kept list", async () => {
    render(VirtualLivesPage, { data: pageData("jp", [live("1"), live("2")]) });
    await screen.findByRole("link", { name: /Live 2/ });
    navigationHarness.leave("/virtual-live/jp/2");
    cleanup();
    navigationHarness.reset();

    navigationHarness.begin("popstate", "/virtual-lives/jp", "/virtual-live/jp/2");
    const { rerender } = render(VirtualLivesPage, {
      data: pageData("jp", [])
    });
    await tick();
    expect(liveLinks("jp")).toEqual(["/virtual-live/jp/1", "/virtual-live/jp/2"]);
    navigationHarness.finish();

    // The region badge leads to the EN list: its data replaces the kept JP list.
    navigationHarness.begin("link", "/virtual-lives/en", "/virtual-lives/jp");
    kit.url = new URL("http://localhost/virtual-lives/en");
    await rerender({ data: pageData("en", [live("7")]) });
    navigationHarness.finish();
    await screen.findByRole("link", { name: /Live 7/ });
    expect(liveLinks("jp")).toEqual([]);
    expect(liveLinks("en")).toEqual(["/virtual-live/en/7"]);
  });
});
