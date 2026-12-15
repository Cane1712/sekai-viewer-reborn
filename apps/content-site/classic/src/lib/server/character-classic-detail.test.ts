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
vi.mock("#lib/server/character-pages.js", () => ({
  aggregateGameCharacterUnitsByRegion: mocks.aggregateGameCharacterUnitsByRegion
}));
vi.mock("#lib/server/unit-profiles.js", () => ({
  fetchUnitProfiles: mocks.fetchUnitProfiles
}));

import { loadClassicCharacter } from "./character-classic-detail";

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
