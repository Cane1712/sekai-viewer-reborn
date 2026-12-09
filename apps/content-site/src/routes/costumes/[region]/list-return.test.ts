import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick, type ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CostumeOutfit } from "#lib/domain/costume.js";
import "#lib/icons/mdi.js";
import { clearListReturns } from "#lib/list-return.js";
import { navigationHarness } from "#lib/test/navigation-harness.js";

const kit = vi.hoisted(() => ({ url: new URL("http://localhost/costumes/jp") }));
vi.mock("$app/navigation", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    goto: vi.fn(async () => {}),
    refreshAll: vi.fn(async () => {}),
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
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import CostumesPage from "./+page.svelte";

type PageData = ComponentProps<typeof CostumesPage>["data"];

const outfit = (id: number): CostumeOutfit => ({ id, name: `Outfit ${id}`, rarity: "normal" });

const pageData = (catalogue: Promise<unknown>, region = "jp") =>
  ({
    region,
    query: { name: "", rarity: "rare", characterId: null, sortOrder: "desc" },
    catalogue,
    characters: Promise.resolve([]),
    uiLocale: "en",
    i18nMessages: { "costume.count": "{count} costumes", "costume.loadMore": "Load more" },
    preferredRegion: "jp",
    globalNotices: [],
    siteVersion: "test",
    sidebarCollapsed: false
  }) as unknown as PageData;

const renderPage = (catalogue: Promise<unknown>) =>
  render(CostumesPage, { data: pageData(catalogue), params: { region: "jp" }, form: null });

const outfitLinks = (): string[] =>
  [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/costume/jp/"]')].map(
    (link) => link.getAttribute("href") ?? ""
  );

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("scrollBy", vi.fn());
  fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          items: [outfit(3), outfit(4)],
          pagination: { page: 2, pageSize: 2, total: 6, hasNext: true }
        })
      )
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationHarness.reset();
  clearListReturns();
  kit.url = new URL("http://localhost/costumes/jp");
});

describe("returning to the costume list", () => {
  it("shows every loaded page on Back, and fresh data when opened by a link", async () => {
    kit.url = new URL("http://localhost/costumes/jp?rarity=rare&sort_order=desc");
    renderPage(
      Promise.resolve({
        items: [outfit(1), outfit(2)],
        pagination: { page: 1, pageSize: 2, total: 6, hasNext: true }
      })
    );
    await fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByRole("link", { name: /Outfit 4/ });
    expect(fetchMock).toHaveBeenCalledOnce();
    navigationHarness.leave("/costume/jp/4");
    cleanup();
    navigationHarness.reset();

    navigationHarness.begin(
      "popstate",
      "/costumes/jp?rarity=rare&sort_order=desc",
      "/costume/jp/4"
    );
    renderPage(new Promise(() => {}));
    await tick();
    expect(outfitLinks()).toEqual([
      "/costume/jp/1",
      "/costume/jp/2",
      "/costume/jp/3",
      "/costume/jp/4"
    ]);
    expect(screen.getByText("6 costumes")).toBeTruthy();
    navigationHarness.finish();

    // Loading more continues from the third page.
    await fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain("page=3");
    cleanup();
    navigationHarness.reset();

    navigationHarness.begin("link", "/costumes/jp?rarity=rare&sort_order=desc", "/costume/jp/4");
    renderPage(new Promise(() => {}));
    await tick();
    expect(outfitLinks()).toEqual([]);
  });

  it("still follows a region change after showing the kept list", async () => {
    renderPage(
      Promise.resolve({
        items: [outfit(1), outfit(2)],
        pagination: { page: 1, pageSize: 2, total: 2, hasNext: false }
      })
    );
    await screen.findByRole("link", { name: /Outfit 2/ });
    navigationHarness.leave("/costume/jp/2");
    cleanup();
    navigationHarness.reset();

    navigationHarness.begin("popstate", "/costumes/jp", "/costume/jp/2");
    const { rerender } = renderPage(new Promise(() => {}));
    await tick();
    expect(outfitLinks()).toEqual(["/costume/jp/1", "/costume/jp/2"]);
    navigationHarness.finish();

    navigationHarness.begin("link", "/costumes/en", "/costumes/jp");
    kit.url = new URL("http://localhost/costumes/en");
    await rerender({
      data: pageData(
        Promise.resolve({
          items: [outfit(9)],
          pagination: { page: 1, pageSize: 2, total: 1, hasNext: false }
        }),
        "en"
      ),
      params: { region: "en" },
      form: null
    });
    navigationHarness.finish();
    await screen.findByRole("link", { name: /Outfit 9/ });
    expect(outfitLinks()).toEqual([]);
    expect(document.querySelector('a[href="/costume/en/9"]')).not.toBeNull();
  });
});
