import { describe, expect, it } from "vitest";
import { toCostumeDetail } from "./costumes.js";
import { newsUrl, toNewsItem } from "./news.js";
import { toUnitMembers, toUnitProfile } from "./units.js";

describe("news", () => {
  it("reads a notice and resolves where it opens", () => {
    expect(
      toNewsItem(
        {
          id: 16,
          title: " 初心者ガイド ",
          informationTag: "Information",
          browseType: "internal",
          path: "information/index.html?id=beginners_guide_v2",
          startAt: 1601434800
        },
        "jp"
      )
    ).toEqual({
      id: 16,
      title: "初心者ガイド",
      tag: "information",
      startAt: 1601434800000,
      endAt: null,
      url: "https://production-web.sekai.colorfulpalette.org/information/index.html?id=beginners_guide_v2",
      external: false
    });
    expect(toNewsItem({ id: 1, title: "x", informationTag: "other", startAt: 1 }, "jp")).toBeNull();
  });

  it("refuses unsafe or foreign targets", () => {
    expect(newsUrl("en", "external", "https://pjsekai.sega.jp/")).toBe("https://pjsekai.sega.jp/");
    expect(newsUrl("en", "external", "javascript:alert(1)")).toBeNull();
    expect(newsUrl("en", "internal", "https://evil.test/x")).toBeNull();
    expect(newsUrl("en", "popup", "x")).toBeNull();
  });
});

describe("units", () => {
  it("reads the profile and the roster, or falls back to the unit's members", () => {
    expect(
      toUnitProfile(
        { unit: "light_sound", unitName: "Leo/need", profileSentence: "…", colorCode: "#4455dd" },
        "light_sound"
      )
    ).toEqual({ unit: "light_sound", name: "Leo/need", sentence: "…", color: "#4455dd" });
    expect(
      toUnitMembers(
        { items: [{ gameCharacterId: 21 }, { gameCharacterId: 1 }, { gameCharacterId: 1 }] },
        "light_sound"
      )
    ).toEqual([1, 21]);
    expect(toUnitMembers(null, "light_sound")).toEqual([1, 2, 3, 4]);
  });
});

describe("costumes", () => {
  it("merges parts that share a picture and orders them by color and part", () => {
    const costume = toCostumeDetail({
      id: 2095001,
      name: "Monstrous Shape",
      designer: "-",
      rarity: "rare",
      characterIds: [11, 12],
      thumbnailAssetbundleName: "cos2095_body",
      colors: [{ id: 1, name: "オリジナル" }],
      costumes: [
        { colorId: 1, partType: "head", characterId: 12, thumbnailAssetbundleName: "cos2095_head" },
        { colorId: 1, partType: "body", characterId: 12, thumbnailAssetbundleName: "cos2095_body" },
        { colorId: 1, partType: "body", characterId: 11, thumbnailAssetbundleName: "cos2095_body" },
        { colorId: 1, partType: "body", characterId: 11 }
      ]
    });
    expect(costume?.designer).toBeNull();
    expect(costume?.parts).toEqual([
      {
        partType: "body",
        colorId: 1,
        thumbnail: "cos2095_body",
        characterIds: [11, 12],
        howToObtain: null
      },
      {
        partType: "head",
        colorId: 1,
        thumbnail: "cos2095_head",
        characterIds: [12],
        howToObtain: null
      }
    ]);
  });
});
