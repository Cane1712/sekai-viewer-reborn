import { describe, expect, it } from "vitest";
import { fetchRemainingPages, readTotalPages } from "./paged-requests";

describe("paged requests", () => {
  it("reads only positive integer page counts", () => {
    expect(readTotalPages(3)).toBe(3);
    for (const value of [0, -1, 1.5, "3", null, undefined, Number.POSITIVE_INFINITY]) {
      expect(readTotalPages(value)).toBeNull();
    }
  });

  it("fetches the remaining pages in order with a few requests at a time", async () => {
    let active = 0;
    let peak = 0;
    const pages = await fetchRemainingPages(12, 20, async (page) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return page;
    });
    expect(pages).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(peak).toBeLessThanOrEqual(5);
  });

  it("refuses a page count beyond the limit without a request", async () => {
    let calls = 0;
    await expect(
      fetchRemainingPages(101, 100, async () => {
        calls += 1;
      })
    ).rejects.toThrow();
    expect(calls).toBe(0);
  });

  it("fails when one page fails and starts no further pages", async () => {
    const requested: number[] = [];
    await expect(
      fetchRemainingPages(40, 100, async (page) => {
        requested.push(page);
        if (page === 3) throw new Error("upstream");
        await new Promise((resolve) => setTimeout(resolve, 1));
      })
    ).rejects.toThrow("upstream");
    expect(requested.length).toBeLessThan(39);
  });
});
