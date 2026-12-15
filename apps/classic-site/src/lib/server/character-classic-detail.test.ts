import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getGameCharactersByRegionById: vi.fn(),
  getGameCharactersByRegionByIdProfile: vi.fn(),
  getCardsByRegionList: vi.fn(),
  aggregateGameCharacterUnitsByRegion: vi.fn(),
  fetchUnitProfiles: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getGameCharactersByRegionById: mocks.getGameCharactersByRegionById,
  getGameCharactersByRegionByIdProfile: mocks.getGameCharactersByRegionByIdProfile,
  getCardsByRegionList: mocks.getCardsByRegionList,
  getCostume3DsByRegionList: vi.fn()
}));
vi.mock("#content/lib/server/character-pages.js", () => ({
  aggregateGameCharacterUnitsByRegion: mocks.aggregateGameCharacterUnitsByRegion
}));
vi.mock("#content/lib/server/unit-profiles.js", () => ({
  fetchUnitProfiles: mocks.fetchUnitProfiles
}));

import {
  buildClassicCharacterDetail,
  listOtherCharacterUnits,
  loadClassicCharacter,
  parseCharacterCostumeParts,
  parseCharacterGalleryCards
} from "./character-classic-detail";

const unitRows = {
  data: {
    items: [
      {
        gameCharacterId: 1,
        unit: "light_sound",
        colorCode: "#33aaee",
        skinColorCode: "#fff5e8",
        skinShadowColorCode1: "#f4b6cd",
        skinShadowColorCode2: "#e982a5"
      },
      { gameCharacterId: 21, unit: "piapro", colorCode: "#33ccbb" },
      { gameCharacterId: 21, unit: "light_sound", colorCode: "#33ccbb" },
      { gameCharacterId: 21, unit: "idol", colorCode: "#33ccbb" }
    ]
  },
  loadFailed: false
};

describe("classic character rows", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue(unitRows);
    mocks.fetchUnitProfiles.mockResolvedValue([
      { unit: "piapro", unitName: "VIRTUAL SINGER" },
      { unit: "light_sound", unitName: "Leo/need" },
      { unit: "idol", unitName: "MORE MORE JUMP!" }
    ]);
  });

  it("builds classic's rows from the character, its unit row and its profile", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({
      data: {
        id: 1,
        firstName: "星乃",
        givenName: "一歌",
        firstNameRuby: "ほしの",
        givenNameRuby: "いちか",
        gender: "female",
        unit: "light_sound"
      }
    });
    mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({
      data: {
        introduction: "Intro",
        birthday: "8月11日",
        height: "162cm",
        characterVoice: "野口瑠璃子",
        scenarioId: "self_ichika_2nd"
      }
    });

    expect(await loadClassicCharacter("https://master-api.test", "jp", 1)).toEqual({
      character: {
        id: 1,
        name: "星乃 一歌",
        ruby: "ほしの いちか",
        gender: "female",
        unit: "light_sound",
        unitName: "Leo/need",
        colors: {
          colorCode: "#33aaee",
          skinColorCode: "#fff5e8",
          skinShadowColorCode1: "#f4b6cd",
          skinShadowColorCode2: "#e982a5"
        },
        profile: [
          { key: "characterVoice", value: "野口瑠璃子" },
          { key: "birthday", value: "8月11日" },
          { key: "height", value: "162cm" },
          { key: "introduction", value: "Intro" }
        ],
        supportUnits: []
      },
      loadFailed: false
    });
    // Only Virtual Singers have support units.
    expect(mocks.getCardsByRegionList).not.toHaveBeenCalled();
  });

  it("lists a Virtual Singer's support units that have cards", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({
      data: { id: 21, firstName: "初音", givenName: "ミク", unit: "piapro" }
    });
    mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ error: true });
    mocks.getCardsByRegionList.mockImplementation(
      async ({ query }: { query: { supportUnit: string } }) => ({
        data: { items: query.supportUnit === "idol" ? [{ id: 1 }] : [] }
      })
    );

    const payload = await loadClassicCharacter("https://master-api.test", "jp", 21);

    expect(payload.character?.supportUnits).toEqual([
      { unit: "idol", unitName: "MORE MORE JUMP!" }
    ]);
    expect(payload.character?.profile).toEqual([]);
    expect(mocks.getCardsByRegionList).toHaveBeenCalledTimes(2);
    // Without the spoiler setting, unreleased cards do not name a support unit.
    expect(mocks.getCardsByRegionList.mock.calls[0]![0].query.spoiler).toBe(false);

    mocks.getCardsByRegionList.mockClear();
    await loadClassicCharacter("https://master-api.test", "jp", 21, true);
    expect(mocks.getCardsByRegionList.mock.calls[0]![0].query.spoiler).toBe(true);
  });

  it("returns no character for one the region lacks", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({ error: true });
    mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ error: true });

    expect(await loadClassicCharacter("https://master-api.test", "en", 7)).toEqual({
      character: null,
      loadFailed: false
    });
  });
});

describe("classic character detail parts", () => {
  it("answers no detail without a character object or id", () => {
    const empty = { profile: null, unitRows: [], unitNames: [] };
    expect(buildClassicCharacterDetail({ ...empty, character: null })).toBeNull();
    expect(buildClassicCharacterDetail({ ...empty, character: { id: "abc" } })).toBeNull();
    expect(buildClassicCharacterDetail({ ...empty, character: { id: " " } })).toBeNull();
  });

  it("reads a numeric string id and falls back to the first unit row and a numbered name", () => {
    expect(
      buildClassicCharacterDetail({
        character: { id: "5" },
        profile: { height: "150cm" },
        unitRows: [null, { gameCharacterId: "5", unit: "street", colorCode: "#ff0000" }],
        unitNames: []
      })
    ).toEqual({
      id: 5,
      name: "#5",
      ruby: null,
      gender: null,
      unit: null,
      unitName: null,
      colors: {
        colorCode: "#ff0000",
        skinColorCode: null,
        skinShadowColorCode1: null,
        skinShadowColorCode2: null
      },
      profile: [{ key: "height", value: "150cm" }],
      supportUnits: []
    });
  });

  it("names a unit without a unit profile by its key", () => {
    const detail = buildClassicCharacterDetail({
      character: { id: 21, unit: "piapro" },
      profile: null,
      unitRows: [],
      unitNames: [],
      supportUnits: ["street"]
    });
    expect(detail?.unitName).toBe("piapro");
    expect(detail?.supportUnits).toEqual([{ unit: "street", unitName: "street" }]);
    expect(detail?.colors.colorCode).toBeNull();
  });

  it("lists the character's other units once each, in row order", () => {
    expect(
      listOtherCharacterUnits(21, "piapro", [
        { gameCharacterId: 21, unit: "piapro" },
        { gameCharacterId: 21, unit: "idol" },
        { gameCharacterId: 22, unit: "street" },
        { gameCharacterId: 21 },
        "not a row",
        { gameCharacterId: 21, unit: "idol" },
        { gameCharacterId: 21, unit: "street" }
      ])
    ).toEqual(["idol", "street"]);
  });

  it("reads gallery cards and marks only trained birthday cards", () => {
    expect(
      parseCharacterGalleryCards({
        items: [
          {
            id: 1,
            prefix: "Birthday",
            assetbundleName: "res001_no050",
            attr: "cute",
            cardRarity: { cardRarityType: "rarity_birthday" },
            initialSpecialTrainingStatus: "done"
          },
          {
            id: 2,
            cardRarity: { cardRarityType: "rarity_4" },
            initialSpecialTrainingStatus: "done"
          },
          { prefix: "No id" },
          null
        ]
      })
    ).toEqual([
      {
        id: 1,
        prefix: "Birthday",
        assetbundleName: "res001_no050",
        attr: "cute",
        rarityType: "rarity_birthday",
        trained: true
      },
      {
        id: 2,
        prefix: null,
        assetbundleName: null,
        attr: null,
        rarityType: "rarity_4",
        trained: false
      }
    ]);
  });

  it("answers no gallery cards for a payload without items", () => {
    expect(parseCharacterGalleryCards(null)).toEqual([]);
    expect(parseCharacterGalleryCards({ items: "none" })).toEqual([]);
  });

  it("keeps only costume parts with every required field", () => {
    const part = { id: 1, groupId: 2, colorId: 3, partType: "body", assetbundleName: "cos_1" };
    expect(
      parseCharacterCostumeParts([
        { ...part, name: "Uniform" },
        { ...part, id: 4 },
        { ...part, groupId: null },
        { ...part, colorId: "x" },
        { ...part, partType: "" },
        { ...part, assetbundleName: null },
        { ...part, id: undefined },
        null
      ])
    ).toEqual([
      { ...part, name: "Uniform" },
      { ...part, id: 4, name: "" }
    ]);
  });
});

describe("classic character loading fallbacks", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ error: true });
  });

  it("builds the character without unit rows or names when those fail", async () => {
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue({ loadFailed: true });
    mocks.fetchUnitProfiles.mockRejectedValue(new Error("offline"));
    mocks.getGameCharactersByRegionById.mockResolvedValue({
      data: { id: 2, firstName: "天馬", unit: "theme_park" }
    });
    const payload = await loadClassicCharacter("https://master-api.test", "jp", 2);
    expect(payload.character).toMatchObject({
      id: 2,
      name: "天馬",
      unitName: "theme_park",
      colors: { colorCode: null }
    });
  });

  it("lists no support units when their lookup fails", async () => {
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue(unitRows);
    mocks.fetchUnitProfiles.mockResolvedValue([]);
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 21, unit: "piapro" } });
    mocks.getCardsByRegionList.mockRejectedValue(new Error("offline"));
    const payload = await loadClassicCharacter("https://master-api.test", "jp", 21);
    expect(payload.character?.supportUnits).toEqual([]);
  });

  it("returns no character when the character response has no data", async () => {
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue(unitRows);
    mocks.fetchUnitProfiles.mockResolvedValue([]);
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: undefined });
    expect(await loadClassicCharacter("https://master-api.test", "jp", 3)).toEqual({
      character: null,
      loadFailed: false
    });
  });
});
