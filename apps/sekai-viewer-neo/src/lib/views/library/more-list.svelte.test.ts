import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoreList, type Paged } from "./more-list.svelte.js";

const page = (items: number[], pageNo: number, hasNext: boolean, total = 10): Paged<number> => ({
  items,
  page: pageNo,
  hasNext,
  total
});

const reply = (body: unknown, ok = true, status = 200): Response =>
  ({ ok, status, json: () => Promise.resolve(body) }) as unknown as Response;

const fetchMock = vi.fn();
const href = (n: number): string => `/library/more?page=${n}`;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("MoreList", () => {
  it("starts from the first page", () => {
    const list = new MoreList(page([1, 2], 1, true, 5), href);
    expect(list.items).toEqual([1, 2]);
    expect(list.hasNext).toBe(true);
    expect(list.total).toBe(5);
    expect(list.loading).toBe(false);
    expect(list.failed).toBe(false);
  });

  it("appends the next page in place", async () => {
    const list = new MoreList(page([1, 2], 1, true), href);
    fetchMock.mockResolvedValueOnce(reply(page([3, 4], 2, true)));
    await list.more();
    expect(fetchMock).toHaveBeenCalledWith("/library/more?page=2");
    expect(list.items).toEqual([1, 2, 3, 4]);
    expect(list.hasNext).toBe(true);
    fetchMock.mockResolvedValueOnce(reply(page([5], 3, false)));
    await list.more();
    expect(fetchMock).toHaveBeenLastCalledWith("/library/more?page=3");
    expect(list.items).toEqual([1, 2, 3, 4, 5]);
    expect(list.hasNext).toBe(false);
    expect(list.loading).toBe(false);
    await list.more();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not ask twice while a page is loading", async () => {
    const list = new MoreList(page([1], 1, true), href);
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (finish = resolve)));
    const first = list.more();
    expect(list.loading).toBe(true);
    await list.more();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(reply(page([2], 2, false)));
    await first;
    expect(list.items).toEqual([1, 2]);
  });

  it("flags a failed page and lets the visitor try again", async () => {
    const list = new MoreList(page([1], 1, true), href);
    fetchMock.mockResolvedValueOnce(reply(null, false, 500));
    await list.more();
    expect(list.failed).toBe(true);
    expect(list.loading).toBe(false);
    expect(list.items).toEqual([1]);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await list.more();
    expect(list.failed).toBe(true);
    fetchMock.mockResolvedValueOnce(reply(page([2], 2, false)));
    await list.more();
    expect(list.failed).toBe(false);
    expect(list.items).toEqual([1, 2]);
  });

  it("drops an answer that belongs to a list before reset", async () => {
    const list = new MoreList(page([1], 1, true), href);
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (finish = resolve)));
    const pending = list.more();
    list.reset(page([9], 1, true, 3), (n) => `/other?page=${n}`);
    finish(reply(page([2], 2, false)));
    await pending;
    expect(list.items).toEqual([9]);
    expect(list.hasNext).toBe(true);
    expect(list.total).toBe(3);
    expect(list.loading).toBe(false);

    // A stale failure does not flag the new list either.
    let fail: (e: Error) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((_, reject) => (fail = reject)));
    const stale = list.more();
    list.reset(page([7], 1, true), href);
    fail(new Error("late"));
    await stale;
    expect(list.failed).toBe(false);
  });

  it("asks the new address after reset", async () => {
    const list = new MoreList(page([1], 1, true), href);
    list.reset(page([5], 4, true), (n) => `/other?p=${n}`);
    fetchMock.mockResolvedValueOnce(reply(page([6], 5, false)));
    await list.more();
    expect(fetchMock).toHaveBeenCalledWith("/other?p=5");
    expect(list.items).toEqual([5, 6]);
  });
});
