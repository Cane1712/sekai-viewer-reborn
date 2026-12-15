import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isBareListUrl,
  listQueryParamsFor,
  pickListQueryParams,
  readListQueryMemory,
  restoredListHref,
  writeListQueryMemory
} from "./list-query-memory.js";

const MUSIC_PARAMS = ["sort_by", "sort_order", "music_tag", "composer"];
const url = (search: string) => new URL(`https://example.test/classic/musics/jp${search}`);

describe("restoredListHref", () => {
  it("opens the saved query when the list is entered without search criteria", () => {
    expect(restoredListHref(url(""), "composer=A&sort_by=id", MUSIC_PARAMS)).toBe(
      "/classic/musics/jp?composer=A&sort_by=id"
    );
  });

  it("leaves an explicit search and its page alone, remembered parameters or not", () => {
    expect(restoredListHref(url("?name=Love&page=3"), "composer=A", MUSIC_PARAMS)).toBeNull();
    expect(restoredListHref(url("?page=2"), "composer=A", MUSIC_PARAMS)).toBeNull();
    expect(restoredListHref(url("?composer=B"), "composer=A", MUSIC_PARAMS)).toBeNull();
  });

  it("keeps the list's identity, presentation and display-setting parameters", () => {
    expect(
      restoredListHref(url("?view=agenda&spoiler=true"), "composer=A", MUSIC_PARAMS, ["view"])
    ).toBe("/classic/musics/jp?composer=A&view=agenda&spoiler=true");
    expect(restoredListHref(url("?view=agenda"), "composer=A", MUSIC_PARAMS)).toBeNull();
  });

  it("restores nothing when nothing is saved", () => {
    expect(restoredListHref(url(""), null, MUSIC_PARAMS)).toBeNull();
    expect(restoredListHref(url(""), "", MUSIC_PARAMS)).toBeNull();
  });
});

describe("isBareListUrl", () => {
  it("counts every parameter outside the context as a search criterion", () => {
    expect(isBareListUrl(url("?family=storyMissions"), ["family"])).toBe(true);
    expect(isBareListUrl(url("?family=storyMissions&character=21"), ["family"])).toBe(false);
    expect(isBareListUrl(url("?ongoing_first=false"), [])).toBe(true);
  });
});

describe("restoredListHref with other saved values", () => {
  it("restores nothing when the saved query has no remembered parameter", () => {
    expect(restoredListHref(url(""), "name=Love&page=2", MUSIC_PARAMS)).toBeNull();
  });

  it("keeps the URL's hash", () => {
    expect(restoredListHref(url("#top"), "composer=A", MUSIC_PARAMS)).toBe(
      "/classic/musics/jp?composer=A#top"
    );
    expect(
      restoredListHref({ pathname: "/classic/musics/jp", search: "" }, "composer=A", MUSIC_PARAMS)
    ).toBe("/classic/musics/jp?composer=A");
  });
});

describe("listQueryParamsFor", () => {
  it("reads a fixed list, a list per URL, or none", () => {
    const perList = (target: { pathname: string }) =>
      target.pathname.endsWith("/jp") ? ["composer"] : ["sort_by"];
    expect(listQueryParamsFor(MUSIC_PARAMS, url(""))).toBe(MUSIC_PARAMS);
    expect(listQueryParamsFor(perList, url(""))).toEqual(["composer"]);
    expect(listQueryParamsFor(undefined, url(""))).toEqual([]);
  });
});

describe("pickListQueryParams", () => {
  it("keeps the remembered parameters in their order, repeated ones included", () => {
    expect(pickListQueryParams("?page=2&music_tag=a&name=x&music_tag=b", MUSIC_PARAMS)).toBe(
      "music_tag=a&music_tag=b"
    );
  });
});

describe("the stored query", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("is saved and read back by key", () => {
    writeListQueryMemory("classic_list_test", "composer=A");
    expect(readListQueryMemory("classic_list_test")).toBe("composer=A");
    expect(readListQueryMemory("classic_list_other")).toBeNull();
  });

  it("reads as nothing and saves nothing where storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(readListQueryMemory("classic_list_test")).toBeNull();
    expect(() => writeListQueryMemory("classic_list_test", "composer=A")).not.toThrow();
    expect(setItem).toHaveBeenCalledOnce();
  });
});
