import { describe, expect, it } from "vitest";
import {
  getCostumeColors,
  getCostumeObtainMethods,
  getCostumePartGroups,
  getCostumeWearers,
  parseCostumeListQuery,
  toCostumeSearchParams,
  type CostumeOutfitDetail
} from "./costume";

describe("parseCostumeListQuery", () => {
  it("reads every filter", () => {
    expect(
      parseCostumeListQuery(
        new URLSearchParams("name=+star+&rarity=rare&character=21&sort_order=desc&spoiler=true")
      )
    ).toEqual({ name: "star", rarity: "rare", characterId: 21, sortOrder: "desc", spoiler: true });
  });

  it("falls back to defaults for missing or invalid values", () => {
    const defaults = {
      name: "",
      rarity: null,
      characterId: null,
      sortOrder: "asc",
      spoiler: false
    };

    expect(parseCostumeListQuery(new URLSearchParams())).toEqual(defaults);
    expect(
      parseCostumeListQuery(
        new URLSearchParams("rarity=mythic&character=0&sort_order=up&spoiler=1")
      )
    ).toEqual(defaults);
    expect(parseCostumeListQuery(new URLSearchParams("character=abc")).characterId).toBeNull();
  });
});

describe("toCostumeSearchParams", () => {
  it("leaves defaults out", () => {
    const query = {
      name: "",
      rarity: null,
      characterId: null,
      sortOrder: "asc",
      spoiler: false
    } as const;

    expect(toCostumeSearchParams(query).toString()).toBe("");
  });

  it("round-trips a query and adds the page", () => {
    const query = {
      name: "star",
      rarity: "rare",
      characterId: 21,
      sortOrder: "desc",
      spoiler: true
    } as const;

    const params = toCostumeSearchParams(query, 2);

    expect(params.get("page")).toBe("2");
    expect(parseCostumeListQuery(params)).toEqual(query);
  });
});

const outfit: CostumeOutfitDetail = {
  id: 1,
  characterIds: [1, 2],
  colorIds: [1, 2],
  partTypes: ["body", "head"],
  colors: [{ id: 1, name: "Original" }, { id: 2 }, {}],
  costumes: [
    {
      id: 1,
      colorId: 1,
      partType: "head",
      thumbnailAssetbundleName: "cos_head",
      howToObtain: "Shop"
    },
    {
      id: 2,
      colorId: 1,
      partType: "body",
      thumbnailAssetbundleName: "cos_body",
      howToObtain: "Shop"
    },
    { id: 3, colorId: 1, partType: "body", thumbnailAssetbundleName: "cos_body" },
    {
      id: 4,
      colorId: 1,
      partType: "cape",
      thumbnailAssetbundleName: "cos_cape",
      howToObtain: "Gacha"
    },
    { id: 5, colorId: 2, partType: "body", thumbnailAssetbundleName: "cos_body_01" },
    { id: 6, colorId: 2, partType: "head" }
  ]
};

describe("getCostumeColors", () => {
  it("lists each color's distinct parts, known parts first", () => {
    expect(getCostumeColors(outfit)).toEqual([
      {
        id: 1,
        name: "Original",
        parts: [
          { partType: "body", thumbnail: "cos_body" },
          { partType: "head", thumbnail: "cos_head" },
          { partType: "cape", thumbnail: "cos_cape" }
        ]
      },
      { id: 2, name: null, parts: [{ partType: "body", thumbnail: "cos_body_01" }] }
    ]);
  });

  it("handles an outfit without colors", () => {
    expect(getCostumeColors({ id: 1 } as CostumeOutfitDetail)).toEqual([]);
  });
});

describe("getCostumePartGroups", () => {
  it("groups each color's parts by part, known parts first, each thumbnail once", () => {
    const colors = getCostumeColors({
      ...outfit,
      costumes: [
        ...(outfit.costumes ?? []),
        { id: 7, colorId: 2, partType: "hair", thumbnailAssetbundleName: "cos_hair" },
        // A part that does not change with the color shows once, under its first color.
        { id: 8, colorId: 2, partType: "head", thumbnailAssetbundleName: "cos_head" }
      ]
    });

    expect(getCostumePartGroups(colors)).toEqual([
      {
        partType: "body",
        variants: [
          { thumbnail: "cos_body", colorId: 1, colorName: "Original" },
          { thumbnail: "cos_body_01", colorId: 2, colorName: null }
        ]
      },
      {
        partType: "head",
        variants: [{ thumbnail: "cos_head", colorId: 1, colorName: "Original" }]
      },
      { partType: "hair", variants: [{ thumbnail: "cos_hair", colorId: 2, colorName: null }] },
      {
        partType: "cape",
        variants: [{ thumbnail: "cos_cape", colorId: 1, colorName: "Original" }]
      }
    ]);
    expect(getCostumePartGroups([])).toEqual([]);
  });
});

describe("getCostumePartGroups ordering", () => {
  it("puts known parts first and unknown ones after, in order of appearance", () => {
    const groups = getCostumePartGroups([
      {
        id: 1,
        name: "A",
        parts: [
          { partType: "body", thumbnail: "body_a" },
          { partType: "cape", thumbnail: "cape_a" },
          { partType: "hair", thumbnail: "hair_a" },
          { partType: "bag", thumbnail: "bag_a" }
        ]
      },
      { id: 2, name: null, parts: [{ partType: "head", thumbnail: "head_b" }] }
    ]);

    expect(groups.map((group) => group.partType)).toEqual(["body", "head", "hair", "cape", "bag"]);
  });
});

describe("getCostumeObtainMethods", () => {
  it("lists each method once, in order", () => {
    expect(getCostumeObtainMethods(outfit)).toEqual(["Shop", "Gacha"]);
    expect(getCostumeObtainMethods({ id: 1 } as CostumeOutfitDetail)).toEqual([]);
  });
});

describe("getCostumeWearers", () => {
  it("shows every wearer up to the limit, without duplicates", () => {
    expect(getCostumeWearers([1, 2, 2, 3])).toEqual({ shown: [1, 2, 3], hidden: 0, total: 3 });
  });

  it("counts the wearers beyond the limit", () => {
    expect(getCostumeWearers([1, 2, 3, 4, 5, 6])).toEqual({
      shown: [1, 2, 3, 4],
      hidden: 2,
      total: 6
    });
    expect(getCostumeWearers([1, 2, 3], 1)).toEqual({ shown: [1], hidden: 2, total: 3 });
  });

  it("has no wearers without character IDs and ignores invalid IDs", () => {
    expect(getCostumeWearers(undefined)).toEqual({ shown: [], hidden: 0, total: 0 });
    expect(getCostumeWearers([0, -1, 7])).toEqual({ shown: [7], hidden: 0, total: 1 });
    expect(getCostumeWearers([1, 2], -3)).toEqual({ shown: [], hidden: 2, total: 2 });
  });
});
