import { describe, expect, it } from "vitest";
import {
  LIST_PAGING_STORAGE_KEY,
  parseListPageParam,
  readListPagingPreference,
  writeListPagingPreference
} from "./list-paging";

describe("parseListPageParam", () => {
  it("reads positive integers only", () => {
    expect(parseListPageParam("3")).toBe(3);
    expect(parseListPageParam("1")).toBe(1);
    expect(parseListPageParam(null)).toBeNull();
    expect(parseListPageParam("")).toBeNull();
    expect(parseListPageParam("0")).toBeNull();
    expect(parseListPageParam("-2")).toBeNull();
    expect(parseListPageParam("2.5")).toBeNull();
    expect(parseListPageParam("abc")).toBeNull();
    expect(parseListPageParam("99999999999999999999")).toBeNull();
  });
});

describe("list paging preference", () => {
  it("defaults to scrolling and remembers pages", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value)
    };
    expect(readListPagingPreference(storage)).toBe("scroll");
    writeListPagingPreference("pages", storage);
    expect(store.get(LIST_PAGING_STORAGE_KEY)).toBe("pages");
    expect(readListPagingPreference(storage)).toBe("pages");
  });

  it("falls back to scrolling when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      }
    };
    expect(readListPagingPreference(broken)).toBe("scroll");
    expect(() => writeListPagingPreference("pages", broken)).not.toThrow();
  });
});
