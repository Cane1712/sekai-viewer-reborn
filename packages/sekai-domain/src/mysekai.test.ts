import { describe, expect, it } from "vitest";
import {
  filterMysekaiMaterials,
  mysekaiFixturePath,
  mysekaiMaterialTab,
  mysekaiResourcePath,
  toMysekaiFixtureDetail,
  toMysekaiFixtureFilters,
  toMysekaiMaterial,
  toMysekaiMaterialDetail,
  toMysekaiPhotoFrame,
  toMysekaiShopItem,
  toMysekaiSoundtrack,
  toMysekaiSoundtrackCategories
} from "./index.js";

// Shapes as the master API answers (JP, 2026-12-16).
const wood = {
  id: 1,
  name: "想いの木材",
  mysekaiMaterialType: "wood",
  mysekaiMaterialRarityType: "rarity_1",
  iconAssetbundleName: "item_wood_1",
  seq: 1,
  description: "木を切ると獲得できる。",
  sites: [{ id: 5, name: "さいしょの原っぱ" }, { name: "no id" }],
  gameCharacterIds: []
};

describe("mysekai materials", () => {
  it("reads a material and its uses", () => {
    expect(toMysekaiMaterial(wood)).toEqual({
      id: 1,
      name: "想いの木材",
      description: "木を切ると獲得できる。",
      materialType: "wood",
      rarity: 1,
      iconBundle: "item_wood_1",
      seq: 1,
      sites: [{ id: 5, name: "さいしょの原っぱ" }],
      characterIds: []
    });
    expect(
      toMysekaiMaterialDetail({
        ...wood,
        usedBy: [
          {
            fixture: {
              id: 2,
              name: "きらめく流星の壁紙",
              mysekaiFixtureType: "surface_appearance",
              mysekaiSettableLayoutType: "wall_appearance",
              assetbundleName: "mis0001"
            },
            quantity: 30
          },
          { fixture: null, quantity: 1 }
        ]
      })?.usedBy
    ).toEqual([
      {
        fixture: {
          id: 2,
          name: "きらめく流星の壁紙",
          fixtureType: "surface_appearance",
          layoutType: "wall_appearance",
          assetBundleName: "mis0001"
        },
        quantity: 30
      }
    ]);
    expect(toMysekaiMaterial({ name: "no id" })).toBeNull();
  });

  it("files every other type under other and filters by tab and name", () => {
    expect(mysekaiMaterialTab("game_character")).toBe("other");
    expect(mysekaiMaterialTab("plant")).toBe("plant");
    const materials = [
      toMysekaiMaterial({ ...wood, id: 3, seq: 3, name: "Heavy Lumber" }),
      toMysekaiMaterial({ ...wood, id: 2, seq: 2, name: "Wish Lumber" }),
      toMysekaiMaterial({ ...wood, id: 9, seq: 9, name: "Memoria", mysekaiMaterialType: "tone" })
    ].filter((item) => item !== null);
    expect(filterMysekaiMaterials(materials, null, "").map((item) => item.id)).toEqual([2, 3, 9]);
    expect(filterMysekaiMaterials(materials, "wood", "wish").map((item) => item.id)).toEqual([2]);
    expect(filterMysekaiMaterials(materials, "other", "").map((item) => item.id)).toEqual([9]);
  });
});

describe("mysekai fixtures", () => {
  it("builds thumbnails, textures for wallpapers and floors", () => {
    expect(
      mysekaiFixturePath({
        assetBundleName: "mdl_chr101_fixture_doll1small",
        fixtureType: "normal",
        layoutType: "floor"
      })
    ).toBe("mysekai/thumbnail/fixture/mdl_chr101_fixture_doll1small_1.webp");
    expect(
      mysekaiFixturePath({
        assetBundleName: "mis0001",
        fixtureType: "surface_appearance",
        layoutType: "wall_appearance"
      })
    ).toBe("mysekai/thumbnail/surface_appearance/mis0001/tex_mis0001_wall_appearance_1.webp");
    expect(mysekaiFixturePath({ assetBundleName: null, fixtureType: null, layoutType: null })).toBe(
      null
    );
  });

  it("reads a fixture's recipe, bonus, tags and colors", () => {
    const detail = toMysekaiFixtureDetail({
      id: 342,
      name: "一歌のぬいぐるみ/S",
      mysekaiFixtureType: "normal",
      mysekaiFixtureMainGenreId: 29,
      mysekaiFixtureSubGenreId: 10,
      mysekaiSettableLayoutType: "floor",
      mysekaiSettableSiteType: "any",
      gridSize: { width: 1, depth: 1, height: 1 },
      assetbundleName: "mdl_chr101_fixture_doll1small",
      flavorText: "一歌のぬいぐるみ/S",
      colorCode: "#ffffff",
      anotherColors: [{ colorCode: "#000000" }, { colorCode: "#ffffff" }],
      mainGenre: { id: 29, name: "ぬいぐるみ" },
      subGenre: { id: 10, name: "ぬいぐるみ" },
      tags: [{ id: 1, name: "星乃一歌", mysekaiFixtureTagType: "game_character", externalId: 1 }],
      blueprint: {
        isEnableSketch: true,
        isObtainedByConvert: false,
        materialCosts: [
          {
            material: {
              id: 35,
              name: "スカイブルーメモリア",
              mysekaiMaterialType: "game_character",
              mysekaiMaterialRarityType: "rarity_4",
              iconAssetbundleName: "item_memoria_1"
            },
            quantity: 3
          }
        ]
      },
      characterBonus: { bonusRate: 1, gameCharacterIds: [1] },
      disassembleMaterials: []
    });
    expect(detail).toMatchObject({
      id: 342,
      mainGenreId: 29,
      siteType: "any",
      gridSize: { width: 1, depth: 1, height: 1 },
      tags: [{ id: 1, tagType: "game_character", externalId: 1 }],
      blueprint: {
        sketchable: true,
        byConvert: false,
        craftLimit: null,
        costs: [
          {
            material: {
              id: 35,
              materialType: "game_character",
              rarity: 4,
              iconBundle: "item_memoria_1"
            },
            quantity: 3
          }
        ]
      },
      disassembly: [],
      characterBonus: { characterIds: [1], rate: 1 },
      colors: ["#ffffff", "#000000"]
    });
    expect(toMysekaiFixtureDetail({ id: 1, name: "plain" })?.blueprint).toBeNull();
  });

  it("keeps genres and the series, unit and character tags", () => {
    expect(
      toMysekaiFixtureFilters({
        mainGenres: [{ id: 2, name: "一般", subGenres: [{ id: 2, name: "ベッド" }] }],
        tags: [
          { id: 1, name: "星乃一歌", mysekaiFixtureTagType: "game_character", externalId: 1 },
          { id: 10342, name: "一歌のぬいぐるみ/S", mysekaiFixtureTagType: "none" }
        ]
      })
    ).toEqual({
      mainGenres: [{ id: 2, name: "一般", subGenres: [{ id: 2, name: "ベッド" }] }],
      tags: [{ id: 1, name: "星乃一歌", tagType: "game_character", externalId: 1 }]
    });
    expect(toMysekaiFixtureFilters(null)).toEqual({ mainGenres: [], tags: [] });
  });
});

describe("mysekai shop, frames and sound tracks", () => {
  it("reads a shop item with its pass limit", () => {
    const item = toMysekaiShopItem({
      id: 1,
      seq: 1,
      mysekaiShopType: "material",
      mysekaiShopExchangeLimitType: "limited_per_mysekai_colorful_pass",
      mysekaiShopExchangeLimitValue: 3,
      costs: [{ resourceType: "jewel", quantity: 500 }],
      resources: [
        {
          resourceType: "mysekai_material",
          resourceId: 12,
          resourceQuantity: 1,
          name: "ダイヤモンド",
          assetbundleName: "item_mineral_7",
          mysekaiMaterialRarityType: "rarity_3"
        }
      ]
    });
    expect(item).toMatchObject({
      limit: { perPass: 3 },
      costs: [{ resourceType: "jewel", quantity: 500 }],
      resources: [{ resourceType: "mysekai_material", name: "ダイヤモンド", rarity: 3 }]
    });
    expect(mysekaiResourcePath(item!.resources[0]!)).toBe(
      "mysekai/thumbnail/material/item_mineral_7.webp"
    );
    expect(mysekaiResourcePath({ resourceType: "mysekai_tool", assetBundleName: "ax0005" })).toBe(
      "mysekai/thumbnail/tool/ax0005.webp"
    );
    expect(
      toMysekaiShopItem({ id: 4, mysekaiShopExchangeLimitType: "none", costs: [], resources: [] })
        ?.limit
    ).toBe("none");
  });

  it("drops a frame description that repeats its name", () => {
    expect(
      toMysekaiPhotoFrame({
        id: 1,
        seq: 1,
        name: "ノーツホワイトフレーム",
        description: "ノーツホワイトフレーム",
        assetbundleName: "decoflame_simple_0001"
      })
    ).toEqual({
      id: 1,
      seq: 1,
      name: "ノーツホワイトフレーム",
      description: null,
      assetBundleName: "decoflame_simple_0001"
    });
  });

  it("reads sound tracks with their audio and the categories with their jackets", () => {
    expect(
      toMysekaiSoundtrack({
        id: 10007,
        mysekaiMusicTrackType: "music_sound_track",
        externalId: 4,
        soundTrack: {
          id: 4,
          title: "セカイの狭間にて",
          musicSoundTrackCategoryId: 2,
          assetbundleName: "sound/scenario/bgm/bgm00036",
          assetbundleFileName: "bgm00036"
        }
      })
    ).toEqual({
      id: 10007,
      trackId: 4,
      title: "セカイの狭間にて",
      categoryId: 2,
      audioPath: "sound/scenario/bgm/bgm00036/bgm00036.mp3"
    });
    expect(
      toMysekaiSoundtrack({ id: 1, mysekaiMusicTrackType: "music", soundTrack: { id: 1 } })
    ).toBeNull();
    expect(
      toMysekaiSoundtrackCategories({
        soundTrackCategories: [
          { id: 1, name: "ユニット総合", assetbundleName: "jacket_s_soundtrack_1" }
        ]
      })
    ).toEqual([
      {
        id: 1,
        name: "ユニット総合",
        jacketPath: "mysekai/music_record_soundtrack/jacket/jacket_s_soundtrack_1.webp"
      }
    ]);
  });
});
