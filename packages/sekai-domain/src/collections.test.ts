import { describe, expect, it } from "vitest";
import { toComicSummary, toCostumeSummary, toHonorSummary, toStampSummary } from "./index.js";

describe("collections", () => {
  it("reads a 3D outfit", () => {
    expect(
      toCostumeSummary({
        id: 2094001,
        name: "White Xmas pullover",
        designer: "-",
        characterIds: [11, "12", null],
        partTypes: ["body", "head"],
        thumbnailAssetbundleName: "cos2094_body",
        publishedAt: 1796050800000
      })
    ).toEqual({
      id: 2094001,
      name: "White Xmas pullover",
      designer: null,
      characterIds: [11, 12],
      partTypes: ["body", "head"],
      thumbnailAssetBundleName: "cos2094_body",
      publishedAt: 1796050800000
    });
    expect(toCostumeSummary({ name: "no id" })).toBeNull();
  });

  it("reads an honor with its group and first level", () => {
    expect(
      toHonorSummary({
        id: 1,
        name: "一歌ファン",
        honorRarity: "low",
        assetbundleName: "honor_0001",
        levels: [
          { level: 1, description: "Rank 5" },
          { level: 2, description: "Rank 10" }
        ],
        group: { id: 1, name: "一歌ファン", honorType: "character" }
      })
    ).toEqual({
      id: 1,
      name: "一歌ファン",
      rarity: "low",
      assetBundleName: "honor_0001",
      groupName: "一歌ファン",
      honorType: "character",
      description: "Rank 5",
      levels: 2
    });
    expect(toHonorSummary({ id: 2, group: { name: "Group" } })).toMatchObject({
      name: "Group",
      description: null,
      levels: 0
    });
  });

  it("drops the bracketed prefix of a stamp name", () => {
    expect(
      toStampSummary({
        id: 1,
        name: "[スタンプ]ミク：よろしく",
        assetbundleName: "stamp0001",
        characterIds: [21]
      })
    ).toEqual({
      id: 1,
      name: "ミク：よろしく",
      assetBundleName: "stamp0001",
      characterIds: [21],
      description: null
    });
    expect(toStampSummary({ id: 2, name: "Plain" })?.name).toBe("Plain");
  });

  it("reads a comic", () => {
    expect(
      toComicSummary({ id: 1001, title: "取り柄", assetbundleName: "comic_0001", fromUserRank: 1 })
    ).toEqual({ id: 1001, title: "取り柄", assetBundleName: "comic_0001", fromUserRank: 1 });
    expect(toComicSummary(null)).toBeNull();
  });
});
