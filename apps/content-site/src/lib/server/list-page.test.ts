import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { readRequestedListPage, skipWhenPastLastPage } from "./list-page";

const read = (search: string) => {
  const locals = documentLocals();
  const page = readRequestedListPage(new URL(`http://localhost/cards/jp${search}`), locals);
  return { page, cache: locals.pageCache };
};

describe("readRequestedListPage", () => {
  beforeEach(() => setPageCache("true"));
  afterEach(() => setPageCache(""));

  it.each([
    ["", 1],
    ["?page=1", 1],
    ["?page=3", 3],
    ["?sort=id&page=12", 12]
  ])("reads %j as page %i and leaves it cacheable", (search, expected) => {
    expect(read(search)).toEqual({ page: expected, cache: undefined });
  });

  it.each([
    ["?page=abc", 1],
    ["?page=0", 1],
    ["?page=-2", 1],
    ["?page=", 1],
    ["?page=01", 1],
    ["?page=+3", 1],
    ["?page=2&page=3", 2]
  ])("keeps the non-canonical %j out of the cache and shows page %i", (search, expected) => {
    expect(read(search)).toEqual({ page: expected, cache: "skip" });
  });

  it("marks nothing with the page cache switched off", () => {
    setPageCache("");
    expect(read("?page=abc")).toEqual({ page: 1, cache: undefined });
  });
});

describe("skipWhenPastLastPage", () => {
  beforeEach(() => setPageCache("true"));
  afterEach(() => setPageCache(""));

  const mark = (requestedPage: number, result: { items: unknown[] } | null) => {
    const locals = documentLocals();
    const returned = skipWhenPastLastPage(locals, requestedPage)(result);
    expect(returned).toBe(result);
    return locals.pageCache;
  };

  it("keeps an empty page past the first out of the cache", () => {
    expect(mark(5, { items: [] })).toBe("skip");
  });

  it.each([
    ["a page with items", 5, { items: [{ id: 1 }] }],
    ["an empty first page (a filter that matches nothing)", 1, { items: [] }],
    ["a failed load, which the hold already marks", 5, null]
  ])("leaves %s as it is", (_name, requestedPage, result) => {
    expect(mark(requestedPage, result)).toBeUndefined();
  });
});
