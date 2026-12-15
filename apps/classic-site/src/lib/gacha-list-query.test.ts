import { describe, expect, it } from "vitest";
import {
  DEFAULT_GACHA_LIST_QUERY,
  countGachaListFilters,
  parseGachaListQuery,
  resetGachaListFilters,
  toGachaListSearchParams,
  type GachaListQuery
} from "./gacha-list-query";

const everyFilter: GachaListQuery = {
  sortBy: "name",
  sortOrder: "asc",
  name: "festa",
  kinds: ["limited", "birthday"],
  pickupCharacters: [1, 21],
  startFrom: "2024-01-01",
  startTo: "2024-12-31",
  ongoingOnly: true,
  spoiler: true,
  ongoingFirst: false
};

describe("gacha list query", () => {
  it("reads the default query from empty parameters", () => {
    expect(parseGachaListQuery(new URLSearchParams())).toEqual(DEFAULT_GACHA_LIST_QUERY);
  });

  it("writes no parameters for the default query on the first page", () => {
    expect(toGachaListSearchParams(DEFAULT_GACHA_LIST_QUERY, 1).toString()).toBe("");
  });

  it("round-trips every filter, the sort and the page through the URL", () => {
    const params = toGachaListSearchParams(everyFilter, 4);
    expect(params.get("page")).toBe("4");
    expect(params.getAll("kind")).toEqual(["limited", "birthday"]);
    expect(params.get("ongoing")).toBe("true");
    expect(parseGachaListQuery(params)).toEqual(everyFilter);
  });

  it("falls back to the defaults for unknown sort values, kinds and dates", () => {
    const query = parseGachaListQuery(
      new URLSearchParams(
        "sort_by=rarity&sort_order=sideways&kind=nope&start_from=2024-02-31&ongoing=yes&name=%20a%20"
      )
    );
    expect(query).toEqual({ ...DEFAULT_GACHA_LIST_QUERY, name: "a" });
  });

  it("reads a descending sort order", () => {
    expect(parseGachaListQuery(new URLSearchParams("sort_by=id&sort_order=desc"))).toMatchObject({
      sortBy: "id",
      sortOrder: "desc"
    });
  });

  it("counts the set filters, a date range and the ongoing filter once each", () => {
    expect(countGachaListFilters(DEFAULT_GACHA_LIST_QUERY)).toBe(0);
    expect(countGachaListFilters(everyFilter)).toBe(5);
    expect(countGachaListFilters({ ...DEFAULT_GACHA_LIST_QUERY, startTo: "2024-01-01" })).toBe(1);
  });

  it("clears the filters but keeps the sort and display flags", () => {
    expect(resetGachaListFilters(everyFilter)).toEqual({
      ...DEFAULT_GACHA_LIST_QUERY,
      sortBy: "name",
      sortOrder: "asc",
      spoiler: true,
      ongoingFirst: false
    });
  });
});
