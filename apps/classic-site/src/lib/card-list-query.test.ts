import { describe, expect, it } from "vitest";
import {
  cardRarityRank,
  countCardListFilters,
  DEFAULT_CARD_LIST_QUERY_STATE,
  getDefaultCardListQueryState,
  hasCardListFilters,
  parseCardListQueryState,
  resetCardListFilters,
  toCardListSearchParams,
  type CardListQueryState
} from "./card-list-query";

const parse = (query: string): CardListQueryState =>
  parseCardListQueryState(new URLSearchParams(query));

describe("parseCardListQueryState", () => {
  it("reads the defaults from an empty query", () => {
    expect(parse("")).toEqual(DEFAULT_CARD_LIST_QUERY_STATE);
  });

  it("reads the sort, name, flags and every filter", () => {
    expect(
      parse(
        "sort_by=power&sort_order=asc&name=%20Smile%20&unit=street&character=5,6&character=6" +
          "&skill=score_up&type=birthday&attr=cool&rarity=rarity_4&support_unit=idol" +
          "&has_3dmv_cut_in=true&spoiler=true"
      )
    ).toEqual({
      sortBy: "power",
      sortOrder: "asc",
      name: "Smile",
      unit: ["street"],
      character: ["5", "6"],
      skill: ["score_up"],
      type: ["birthday"],
      attr: ["cool"],
      rarity: ["rarity_4"],
      supportUnit: ["idol"],
      has3dmvCutIn: true,
      spoiler: true
    });
  });

  it("falls back to release order for an unknown sort and descending for another order", () => {
    expect(parse("sort_by=hp&sort_order=up")).toMatchObject({
      sortBy: "releaseAt",
      sortOrder: "desc"
    });
  });

  it("drops empty and repeated list values", () => {
    expect(parse("attr=,cool,%20,cool").attr).toEqual(["cool"]);
  });
});

describe("toCardListSearchParams", () => {
  it("leaves the defaults out", () => {
    expect(toCardListSearchParams(getDefaultCardListQueryState()).toString()).toBe("");
  });

  it("writes every non-default value and a page above 1", () => {
    const query = parse(
      "sort_by=id&sort_order=asc&name=Smile&unit=street&character=5&skill=score_up&type=normal" +
        "&attr=cool&rarity=rarity_4&support_unit=idol&has_3dmv_cut_in=true&spoiler=true"
    );
    expect(toCardListSearchParams(query, 3).toString()).toBe(
      "sort_by=id&sort_order=asc&name=Smile&unit=street&character=5&attr=cool" +
        "&support_unit=idol&skill=score_up&rarity=rarity_4&type=normal&has_3dmv_cut_in=true" +
        "&spoiler=true&page=3"
    );
  });

  it("round-trips through the parser", () => {
    const query = parse("sort_by=rarity&character=1&character=2&rarity=rarity_3");
    expect(parse(toCardListSearchParams(query).toString())).toEqual(query);
  });

  it("leaves page 1 out", () => {
    expect(toCardListSearchParams(getDefaultCardListQueryState(), 1).has("page")).toBe(false);
  });
});

describe("card list filters", () => {
  it("counts each active filter once, not the sort or the spoiler flag", () => {
    expect(countCardListFilters(parse("sort_by=id&spoiler=true"))).toBe(0);
    expect(
      countCardListFilters(parse("name=a&character=1&character=2&attr=cool&has_3dmv_cut_in=true"))
    ).toBe(4);
  });

  it("tells whether any filter is active", () => {
    expect(hasCardListFilters(parse(""))).toBe(false);
    expect(hasCardListFilters(parse("support_unit=idol"))).toBe(true);
  });

  it("clears the filters but keeps the sort and the spoiler flag", () => {
    const reset = resetCardListFilters(
      parse("sort_by=power&sort_order=asc&spoiler=true&name=a&unit=idol&rarity=rarity_4")
    );
    expect(reset).toEqual({
      ...DEFAULT_CARD_LIST_QUERY_STATE,
      sortBy: "power",
      sortOrder: "asc",
      spoiler: true
    });
  });

  it("gives each default state its own lists", () => {
    const first = getDefaultCardListQueryState();
    first.rarity.push("rarity_4");
    expect(getDefaultCardListQueryState().rarity).toEqual([]);
  });
});

describe("cardRarityRank", () => {
  it("ranks the stars and puts birthday and unknown cards at 0", () => {
    expect(["rarity_1", "rarity_2", "rarity_3", "rarity_4"].map(cardRarityRank)).toEqual([
      1, 2, 3, 4
    ]);
    expect(cardRarityRank("rarity_birthday")).toBe(0);
    expect(cardRarityRank(null)).toBe(0);
    expect(cardRarityRank(undefined)).toBe(0);
  });
});
