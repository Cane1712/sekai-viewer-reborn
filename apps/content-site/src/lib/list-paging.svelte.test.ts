import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/state", () => import("#lib/test/reactive-app-state.svelte.js"));
vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}) }));

import { goto } from "$app/navigation";
import { page } from "#lib/test/reactive-app-state.svelte.js";
import { createListPaging } from "./list-paging.svelte";
import { LIST_PAGING_STORAGE_KEY } from "./list-paging";

const pageHref = (n: number) => `/cards/jp?sort=id&page=${n}`;
const scrollHref = () => "/cards/jp?sort=id";

let cleanup: (() => void) | null = null;

const mount = (address: string) => {
  page.url = new URL(address, "http://localhost");
  let paging: ReturnType<typeof createListPaging> | null = null;
  cleanup = $effect.root(() => {
    paging = createListPaging({ pageHref, scrollHref });
  });
  flushSync();
  return paging!;
};

describe("createListPaging", () => {
  beforeEach(() => {
    vi.mocked(goto).mockClear();
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup?.();
    cleanup = null;
  });

  it("scrolls on an address without a page when nothing was saved", () => {
    const paging = mount("/cards/jp?sort=id");
    expect(paging.mode).toBe("scroll");
    expect(paging.pages).toBe(false);
    expect(goto).not.toHaveBeenCalled();
  });

  it("shows pages on an address with ?page, whatever was saved", () => {
    window.localStorage.setItem(LIST_PAGING_STORAGE_KEY, "scroll");
    const paging = mount("/cards/jp?sort=id&page=3");
    expect(paging.mode).toBe("pages");
    expect(paging.pages).toBe(true);
    expect(goto).not.toHaveBeenCalled();
  });

  it("names page 1 in the address, shallowly, when the viewer saved page mode", () => {
    window.localStorage.setItem(LIST_PAGING_STORAGE_KEY, "pages");
    const paging = mount("/cards/jp?sort=id#top");
    expect(paging.mode).toBe("pages");
    expect(goto).toHaveBeenCalledExactlyOnceWith("/cards/jp?sort=id&page=1#top", {
      shallow: true,
      replace: true
    });
  });

  it("follows the address when it gains or loses its page", () => {
    const paging = mount("/cards/jp?sort=id&page=2");
    expect(paging.mode).toBe("pages");

    // Back to an address without a page, with scrolling saved.
    page.url = new URL("/cards/jp?sort=id", "http://localhost");
    flushSync();
    expect(paging.mode).toBe("scroll");

    // Forward to a linked page.
    page.url = new URL("/cards/jp?sort=id&page=4", "http://localhost");
    flushSync();
    expect(paging.mode).toBe("pages");
    expect(goto).not.toHaveBeenCalled();
  });

  it("treats an invalid page value as no page", () => {
    const paging = mount("/cards/jp?page=abc");
    expect(paging.mode).toBe("scroll");
  });

  it("toggles between the modes, saves the choice and starts the list over", () => {
    const paging = mount("/cards/jp?sort=id");

    paging.toggle();
    expect(paging.mode).toBe("pages");
    expect(window.localStorage.getItem(LIST_PAGING_STORAGE_KEY)).toBe("pages");
    expect(goto).toHaveBeenLastCalledWith(pageHref(1), { replace: true });

    paging.toggle();
    expect(paging.mode).toBe("scroll");
    expect(window.localStorage.getItem(LIST_PAGING_STORAGE_KEY)).toBe("scroll");
    expect(goto).toHaveBeenLastCalledWith(scrollHref(), { replace: true });
    expect(goto).toHaveBeenCalledTimes(2);
  });

  it("reloads the given page from the server on retry", () => {
    const paging = mount("/cards/jp?sort=id&page=5");
    paging.retry(5);
    expect(goto).toHaveBeenCalledExactlyOnceWith(pageHref(5), {
      replace: true,
      reset: false,
      refreshAll: true
    });
    expect(paging.mode).toBe("pages");
  });
});
