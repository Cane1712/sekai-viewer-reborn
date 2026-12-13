import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test"),
  getGameCharactersByRegionById: vi.fn(),
  getGameCharactersByRegionByIdProfile: vi.fn(),
  getGameCharactersRegionsByIdAvailability: vi.fn(),
  getCardsByRegionList: vi.fn(),
  parseCharacter: vi.fn(),
  parseCharacterUnits: vi.fn(),
  parseCharacterProfile: vi.fn(),
  parseRelatedCharacterCards: vi.fn(),
  parseRelatedCharacterCardTotal: vi.fn(),
  normalizeCharacterAvailability: vi.fn(),
  aggregateGameCharacterUnitsByRegion: vi.fn(),
  fetchCharacterRankReferences: vi.fn(),
  fetchCharacterMissions: vi.fn(),
  fetchUnitProfiles: vi.fn(),
  getUnitName: vi.fn(),
  toUnitProfileMap: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionList: mocks.getCardsByRegionList,
  getGameCharactersByRegionById: mocks.getGameCharactersByRegionById,
  getGameCharactersByRegionByIdProfile: mocks.getGameCharactersByRegionByIdProfile,
  getGameCharactersRegionsByIdAvailability: mocks.getGameCharactersRegionsByIdAvailability
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: mocks.getMasterApiBaseUrl }));
vi.mock("#lib/server/character-detail.js", () => ({
  normalizeCharacterAvailability: mocks.normalizeCharacterAvailability,
  parseRelatedCharacterCards: mocks.parseRelatedCharacterCards,
  parseRelatedCharacterCardTotal: mocks.parseRelatedCharacterCardTotal
}));
vi.mock("#lib/server/character-list.js", () => ({
  parseCharacter: mocks.parseCharacter,
  parseCharacterUnits: mocks.parseCharacterUnits
}));
vi.mock("#lib/server/character-profile.js", () => ({
  parseCharacterProfile: mocks.parseCharacterProfile
}));
vi.mock("#lib/server/character-pages.js", () => ({
  aggregateGameCharacterUnitsByRegion: mocks.aggregateGameCharacterUnitsByRegion
}));
vi.mock("#lib/server/mission-list.js", () => ({
  fetchCharacterRankReferences: mocks.fetchCharacterRankReferences,
  fetchCharacterMissions: mocks.fetchCharacterMissions
}));
vi.mock("#lib/server/unit-profiles.js", () => ({
  fetchUnitProfiles: mocks.fetchUnitProfiles,
  getUnitName: mocks.getUnitName,
  toUnitProfileMap: mocks.toUnitProfileMap
}));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

type CharacterPageData = {
  region: string;
  characterId: string;
  payload: Promise<{ character: null; loadFailed: boolean }>;
  characterRanks: Promise<{ items: unknown[]; honors: unknown; loadFailed: boolean }>;
  characterMissions: Promise<{ items: unknown[]; loadFailed: boolean }>;
  availableRegions: Promise<string[]>;
};

const characterUrl = (search = ""): URL =>
  new URL(`https://viewer.example/character/jp/7${search}`);

describe("character detail page load", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getGameCharactersByRegionById.mockResolvedValue({ error: true });
    mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ error: true });
    mocks.getGameCharactersRegionsByIdAvailability.mockResolvedValue({ error: true });
    mocks.getCardsByRegionList.mockResolvedValue({ error: true });
    mocks.parseCharacterUnits.mockReturnValue([]);
    mocks.parseCharacter.mockReturnValue({ id: 7, name: "Miku", unit: null });
    mocks.parseCharacterProfile.mockReturnValue(null);
    mocks.parseRelatedCharacterCards.mockReturnValue([]);
    mocks.parseRelatedCharacterCardTotal.mockReturnValue(0);
    mocks.normalizeCharacterAvailability.mockReturnValue([]);
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue({ loadFailed: true, data: null });
    mocks.fetchCharacterRankReferences.mockResolvedValue([]);
    mocks.fetchCharacterMissions.mockResolvedValue([]);
    mocks.fetchUnitProfiles.mockResolvedValue([]);
    mocks.toUnitProfileMap.mockReturnValue(new Map());
    mocks.getUnitName.mockReturnValue(null);
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      await expect(
        load({ params: { region: "jp", id }, url: characterUrl() } as Parameters<typeof load>[0])
      ).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(mocks.getGameCharactersByRegionById).not.toHaveBeenCalled();
      expect(mocks.getGameCharactersRegionsByIdAvailability).not.toHaveBeenCalled();
      expect(mocks.fetchCharacterRankReferences).not.toHaveBeenCalled();
      expect(mocks.fetchCharacterMissions).not.toHaveBeenCalled();
    }
  );

  it("returns the normalized region without requiring layout i18n inputs", async () => {
    const result = (await load({
      locals: {},
      params: { region: "invalid", id: "7" },
      url: characterUrl()
    } as Parameters<typeof load>[0])) as CharacterPageData;

    expect(result.region).toBe("jp");
    expect(result.characterId).toBe("7");
    expect(mocks.getMasterApiBaseUrl).toHaveBeenCalledOnce();
  });

  it("loads Character Rank references independently from the character payload", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });
    mocks.fetchCharacterRankReferences.mockResolvedValue([
      {
        characterRank: 1,
        rewards: [
          {
            id: 10,
            resourceBoxPurpose: null,
            resourceBoxType: null,
            details: [
              {
                resourceBoxId: 10,
                resourceBoxPurpose: null,
                resourceId: 2,
                resourceLevel: null,
                resourceQuantity: 100,
                resourceType: "coin",
                seq: 1
              },
              {
                resourceBoxId: 10,
                resourceBoxPurpose: null,
                resourceId: 4,
                resourceLevel: 2,
                resourceQuantity: 1,
                resourceType: "honor",
                seq: 2
              }
            ]
          }
        ]
      }
    ]);

    const result = (await load({
      locals: {},
      params: { region: "jp", id: "7" },
      url: characterUrl()
    } as Parameters<typeof load>[0])) as CharacterPageData;

    await expect(result.payload).resolves.toMatchObject({ loadFailed: false });
    await expect(result.characterRanks).resolves.toMatchObject({
      loadFailed: false,
      items: [{ characterRank: 1 }]
    });
    expect(mocks.fetchCharacterRankReferences).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      7
    );
  });

  it("keeps the character payload available when Character Rank loading fails", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });
    mocks.fetchCharacterRankReferences.mockRejectedValue(new Error("rank request failed"));

    const result = (await load({
      locals: {},
      params: { region: "jp", id: "7" },
      url: characterUrl()
    } as Parameters<typeof load>[0])) as CharacterPageData;

    await expect(result.payload).resolves.toMatchObject({
      character: { id: 7 },
      loadFailed: false
    });
    await expect(result.characterRanks).resolves.toEqual({
      items: [],
      loadFailed: true
    });
  });

  it("loads character missions independently from the character payload", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });
    mocks.fetchCharacterMissions.mockResolvedValue([{ id: 1001, family: "characterMissionV2s" }]);

    const result = (await load({
      locals: {},
      params: { region: "tw", id: "7" },
      url: characterUrl()
    } as Parameters<typeof load>[0])) as CharacterPageData;

    await expect(result.characterMissions).resolves.toEqual({
      items: [{ id: 1001, family: "characterMissionV2s" }],
      loadFailed: false
    });
    expect(mocks.fetchCharacterMissions).toHaveBeenCalledWith("https://master-api.test", "tw", 7);
  });

  it("keeps the character payload available when character mission loading fails", async () => {
    mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });
    mocks.fetchCharacterMissions.mockRejectedValue(new Error("mission request failed"));

    const result = (await load({
      locals: {},
      params: { region: "jp", id: "7" },
      url: characterUrl()
    } as Parameters<typeof load>[0])) as CharacterPageData;

    await expect(result.payload).resolves.toMatchObject({ loadFailed: false });
    await expect(result.characterRanks).resolves.toMatchObject({ items: [], loadFailed: false });
    await expect(result.characterMissions).resolves.toEqual({ items: [], loadFailed: true });
  });

  it.each([
    ["", false],
    ["?spoiler=true", true]
  ] as const)(
    "lists the character's cards with the page's spoiler query %j",
    async (search, spoiler) => {
      mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });

      const result = (await load({
        locals: {},
        params: { region: "jp", id: "7" },
        url: characterUrl(search)
      } as Parameters<typeof load>[0])) as CharacterPageData;
      await result.payload;

      expect(mocks.getCardsByRegionList).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ query: expect.objectContaining({ character: "7", spoiler }) })
      );
    }
  );

  describe("page cache", () => {
    const loadLocals = async () => {
      const locals: App.Locals = documentLocals();
      const result = (await load({
        locals,
        params: { region: "jp", id: "7" },
        url: characterUrl()
      } as Parameters<typeof load>[0])) as CharacterPageData;
      await Promise.all([result.payload, result.availableRegions]);
      return locals;
    };

    beforeEach(() => {
      setPageCache("true");
      mocks.getGameCharactersByRegionById.mockResolvedValue({ data: { id: 7 } });
      mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ data: {} });
      mocks.getGameCharactersRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
      mocks.normalizeCharacterAvailability.mockReturnValue(["jp"]);
      mocks.getCardsByRegionList.mockResolvedValue({ data: { items: [] } });
      mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue({ loadFailed: false, data: {} });
      mocks.fetchUnitProfiles.mockResolvedValue([{ unit: "piapro", unitName: "VIRTUAL SINGER" }]);
    });
    afterEach(() => {
      setPageCache("");
    });

    it("leaves a fully loaded character cacheable", async () => {
      expect((await loadLocals()).pageCache).toBeUndefined();
    });

    it.each([
      [
        "the character is not found",
        () => mocks.getGameCharactersByRegionById.mockResolvedValue({ error: { status: 404 } })
      ],
      [
        "the units failed",
        () => mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue({ loadFailed: true })
      ],
      ["the unit names are empty", () => mocks.fetchUnitProfiles.mockResolvedValue([])],
      [
        "the profile failed",
        () => mocks.getGameCharactersByRegionByIdProfile.mockResolvedValue({ error: true })
      ],
      [
        "the related cards failed",
        () => mocks.getCardsByRegionList.mockResolvedValue({ error: true })
      ],
      [
        "the region availability failed",
        () => mocks.getGameCharactersRegionsByIdAvailability.mockResolvedValue({ error: true })
      ],
      [
        "the Character Rank failed",
        () => mocks.fetchCharacterRankReferences.mockRejectedValue(new Error("down"))
      ]
    ])("keeps the page out of the cache when %s", async (_name, arrange) => {
      arrange();
      expect((await loadLocals()).pageCache).toBe("skip");
    });
  });
});
