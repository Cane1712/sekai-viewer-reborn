import { describe, expect, it } from "vitest";
import type { MysekaiFixtureTag } from "#content/lib/domain/mysekai.js";
import {
  countClassicFixtureFilters,
  DEFAULT_CLASSIC_FIXTURE_LIST_QUERY,
  getGameCharacterOfUnit,
  getSelectedFixtureTag,
  parseClassicFixtureListQuery,
  setSelectedFixtureTag,
  toClassicFixtureSearchParams
} from "./mysekai-fixture-query";

describe("classic fixture list query", () => {
  it("reads and writes every classic filter and the order", () => {
    const query = parseClassicFixtureListQuery(
      new URLSearchParams(
        "name=%20table%20&main_genre_id=2&sub_genre_id=3&tag=61&chara=1,21&sketch=true&convert=false&assembled=true&disassembled=false&sort_by=name&sort_order=asc"
      )
    );
    expect(query).toEqual({
      name: "table",
      mainGenreId: 2,
      subGenreId: 3,
      tagIds: [61],
      characterIds: [1, 21],
      sketch: true,
      convert: false,
      assembled: true,
      disassembled: false,
      sortBy: "name",
      sortOrder: "asc"
    });
    expect(toClassicFixtureSearchParams(query, 2).toString()).toBe(
      "page=2&name=table&main_genre_id=2&sub_genre_id=3&tag=61&chara=1%2C21&sketch=true&convert=false&assembled=true&disassembled=false&sort_by=name&sort_order=asc"
    );
    expect(countClassicFixtureFilters(query)).toBe(9);
  });

  it("defaults to classic's order (ID, descending) and drops invalid values", () => {
    const query = parseClassicFixtureListQuery(
      new URLSearchParams("tag=-1&chara=x,0&sketch=maybe&sort_by=seq&sort_order=up")
    );
    expect(query).toEqual(DEFAULT_CLASSIC_FIXTURE_LIST_QUERY);
    expect(countClassicFixtureFilters(query)).toBe(0);
    expect(toClassicFixtureSearchParams(query).toString()).toBe("");
  });

  it("keeps a sub genre without a main genre, as classic does", () => {
    expect(parseClassicFixtureListQuery(new URLSearchParams("sub_genre_id=3")).subGenreId).toBe(3);
  });

  it("folds Reborn's tag filters into the tag list", () => {
    expect(
      parseClassicFixtureListQuery(new URLSearchParams("series=61&unit=5&character=10&tag=5"))
        .tagIds
    ).toEqual([5, 61, 10]);
  });

  it("maps game character units to their characters", () => {
    expect(getGameCharacterOfUnit(1)).toBe(1);
    expect(getGameCharacterOfUnit(26)).toBe(26);
    expect(getGameCharacterOfUnit(27)).toBe(21);
    expect(getGameCharacterOfUnit(31)).toBe(21);
    expect(getGameCharacterOfUnit(32)).toBe(22);
    expect(getGameCharacterOfUnit(56)).toBe(26);
  });
});

describe("classic fixture tag groups", () => {
  const tags: MysekaiFixtureTag[] = [
    { id: 1, mysekaiFixtureTagType: "series", name: "Series A" },
    { id: 2, mysekaiFixtureTagType: "series", name: "Series B" },
    { id: 3, mysekaiFixtureTagType: "unit", name: "Leo/need" },
    { id: 4, mysekaiFixtureTagType: "game_character", name: "Ichika" }
  ];

  it("reads the selection of each group", () => {
    expect(getSelectedFixtureTag([3, 1, 4], tags, "series")).toBe(1);
    expect(getSelectedFixtureTag([3, 1, 4], tags, "unit")).toBe(3);
    expect(getSelectedFixtureTag([3, 1, 4], tags, null)).toBe(4);
    expect(getSelectedFixtureTag([3], tags, "series")).toBeNull();
  });

  it("replaces one group's selection and keeps the others", () => {
    expect(setSelectedFixtureTag([1, 3], tags, "series", 2)).toEqual([3, 2]);
    expect(setSelectedFixtureTag([1, 3], tags, "unit", null)).toEqual([1]);
    expect(setSelectedFixtureTag([1, 3], tags, null, 4)).toEqual([1, 3, 4]);
  });
});
