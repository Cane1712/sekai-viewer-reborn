import { describe, expect, it } from "vitest";
import {
  filterComicsByTitle,
  getComicEpisodeNumber,
  parseComicSortOrder,
  sortComicsById,
  toComicSearchParams,
  type ComicItem
} from "./comic";

const comics: ComicItem[] = [
  { id: 1, title: "Lunch Together" },
  { id: 2, title: "一緒に食べよ！" },
  { id: 3 }
];
const ids = (name: string): (number | undefined)[] =>
  filterComicsByTitle(comics, name).map((comic) => comic.id);

describe("filterComicsByTitle", () => {
  it("keeps every comic without a search", () => {
    expect(ids("")).toEqual([1, 2, 3]);
    expect(ids("   ")).toEqual([1, 2, 3]);
  });

  it("matches part of a title, ignoring case and outer spaces", () => {
    expect(ids(" lunch ")).toEqual([1]);
    expect(ids("食べ")).toEqual([2]);
  });

  it("leaves out comics that do not match, including ones without a title", () => {
    expect(ids("nothing")).toEqual([]);
  });
});

describe("parseComicSortOrder", () => {
  it("reads desc and falls back to asc", () => {
    expect(parseComicSortOrder("desc")).toBe("desc");
    expect(parseComicSortOrder("asc")).toBe("asc");
    expect(parseComicSortOrder(null)).toBe("asc");
    expect(parseComicSortOrder("newest")).toBe("asc");
  });
});

describe("sortComicsById", () => {
  const unordered: ComicItem[] = [{ id: 3 }, { title: "No ID" }, { id: 1 }, { id: 2 }];

  it("orders by ID in either direction and keeps comics without an ID last", () => {
    expect(sortComicsById(unordered, "asc").map((comic) => comic.id)).toEqual([1, 2, 3, undefined]);
    expect(sortComicsById(unordered, "desc").map((comic) => comic.id)).toEqual([
      3,
      2,
      1,
      undefined
    ]);
  });

  it("leaves the input untouched", () => {
    sortComicsById(unordered, "asc");
    expect(unordered.map((comic) => comic.id)).toEqual([3, undefined, 1, 2]);
  });
});

describe("toComicSearchParams", () => {
  it("keeps the search and only a non-default order", () => {
    expect(toComicSearchParams("", "asc").toString()).toBe("");
    expect(toComicSearchParams("lunch time", "asc").toString()).toBe("name=lunch+time");
    expect(toComicSearchParams("lunch", "desc").toString()).toBe("name=lunch&sort_order=desc");
    expect(toComicSearchParams("", "desc").toString()).toBe("sort_order=desc");
  });
});

describe("getComicEpisodeNumber", () => {
  it("reads the episode from the bundle name, also where a region's list starts later", () => {
    expect(getComicEpisodeNumber({ id: 1001, assetbundleName: "comic_0001" })).toBe(1);
    expect(getComicEpisodeNumber({ id: 1041, assetbundleName: "comic_0041" })).toBe(41);
    expect(getComicEpisodeNumber({ id: 1068, assetbundleName: "comic_0068" })).toBe(68);
  });

  it("falls back to the ID when the bundle name has no episode number", () => {
    expect(getComicEpisodeNumber({ id: 1001, assetbundleName: "comic_sample" })).toBe(1001);
    expect(getComicEpisodeNumber({ id: 1002, assetbundleName: "comic_0000" })).toBe(1002);
    expect(getComicEpisodeNumber({ id: 1003 })).toBe(1003);
    expect(getComicEpisodeNumber({ title: "No ID" })).toBeNull();
  });
});
