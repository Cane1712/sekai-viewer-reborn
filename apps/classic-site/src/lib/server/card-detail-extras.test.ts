import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getCharacterRanksByRegionList: vi.fn(),
  getMusicsByRegionById: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);

const raw = vi.hoisted(() => ({
  fetchCardCutInMusicId: vi.fn(),
  fetchCardEpisodeItems: vi.fn(),
  fetchCardMasterLessonRewards: vi.fn(),
  fetchCardMasterLessons: vi.fn(),
  fetchCardRawExtras: vi.fn(),
  fetchCardRewardBoxes: vi.fn(),
  fetchMaterialNames: vi.fn(),
  fetchRawSkill: vi.fn()
}));
vi.mock("./card-raw", () => raw);

import type { CardDetail } from "#content/lib/domain/card-detail.js";
import { fetchCardDetailExtras } from "./card-detail-extras";

const card = (overrides: Partial<CardDetail> = {}): CardDetail => ({
  id: "100",
  title: "Card",
  assetBundleName: "res001_no100",
  attr: "cool",
  rarityType: "rarity_4",
  maxLevel: 50,
  trainingMaxLevel: 60,
  maxSkillLevel: 4,
  character: { id: 21, firstName: null, givenName: "Miku", unit: "piapro" },
  supportUnit: "street",
  cardSupplyType: "normal",
  cardSupplyAssetBundleName: null,
  initialSpecialTrainingStatus: null,
  releaseAt: null,
  archivePublishedAt: null,
  seq: null,
  flavorText: null,
  gachaPhrase: null,
  skill: null,
  ...overrides
});

const run = (detail: CardDetail = card()) =>
  fetchCardDetailExtras({ baseUrl: "https://api.test", region: "jp", card: detail });

beforeEach(() => {
  vi.resetAllMocks();
  raw.fetchCardRawExtras.mockResolvedValue(
    new Map([
      [100, { power: 1, specialTrainingSkillId: 77, specialTrainingSkillName: "Second Skill" }]
    ])
  );
  raw.fetchCardMasterLessons.mockResolvedValue([
    {
      masterRank: 1,
      power: [100, 100, 100],
      costs: [
        { resourceId: 40, quantity: 2, unit: null, characterId: null },
        { resourceId: 41, quantity: 3, unit: "street", characterId: null },
        { resourceId: 42, quantity: 4, unit: "piapro", characterId: null },
        { resourceId: 43, quantity: 5, unit: "idol", characterId: null },
        { resourceId: 44, quantity: 6, unit: null, characterId: 21 },
        { resourceId: 45, quantity: 7, unit: null, characterId: 1 }
      ]
    }
  ]);
  raw.fetchCardMasterLessonRewards.mockResolvedValue([
    { masterRank: 1, resourceBoxId: 501 },
    { masterRank: 2, resourceBoxId: 502 }
  ]);
  raw.fetchCardEpisodeItems.mockResolvedValue({
    "11": { costs: [{ resourceId: 3, quantity: 10 }], rewardBoxIds: [601] },
    "12": { costs: [{ resourceId: 3, quantity: 20 }], rewardBoxIds: [601, 602] }
  });
  raw.fetchCardCutInMusicId.mockResolvedValue(74);
  raw.fetchRawSkill.mockResolvedValue({
    id: 77,
    description: "Score up {{1;v}}%",
    skillEffects: [
      {
        id: 1,
        skillEffectType: "score_up",
        skillEffectDetails: [{ level: 1, activateEffectValue: 100 }]
      }
    ]
  });
  raw.fetchCardRewardBoxes.mockImplementation(
    async (_region: string, purpose: string, ids: number[]) =>
      Object.fromEntries(
        ids.map((id) => [
          id,
          purpose === "master_lesson_reward"
            ? [
                {
                  resourceType: "material",
                  resourceId: 50,
                  resourceQuantity: 1,
                  resourceLevel: null,
                  resourceAssetbundleName: null
                }
              ]
            : [
                {
                  resourceType: "jewel",
                  resourceId: null,
                  resourceQuantity: 50,
                  resourceLevel: null,
                  resourceAssetbundleName: null
                },
                {
                  resourceType: "material",
                  resourceId: null,
                  resourceQuantity: 1,
                  resourceLevel: null,
                  resourceAssetbundleName: null
                }
              ]
        ])
      )
  );
  raw.fetchMaterialNames.mockResolvedValue({ 3: "Wish Piece", 40: "Charm", 50: "Gem" });
  sdk.getCharacterRanksByRegionList.mockResolvedValue({ data: { pagination: { total: 160 } } });
  sdk.getMusicsByRegionById.mockResolvedValue({ data: { title: "Tell Your World" } });
});

describe("fetchCardDetailExtras", () => {
  it("parses the trained skill from the raw skills row with its own name", async () => {
    const extras = await run();
    expect(raw.fetchRawSkill).toHaveBeenCalledWith("jp", 77);
    expect(extras.trainedSkill).toMatchObject({
      name: "Second Skill",
      description: "Score up {{1;v}}%",
      maxSkillLevel: 4,
      effects: [expect.objectContaining({ id: 1, type: "score_up" })]
    });
  });

  it("keeps only the master lesson costs for the card's units and character", async () => {
    const extras = await run();
    expect(extras.masterLessons).toEqual([
      {
        masterRank: 1,
        power: [100, 100, 100],
        costs: [
          { resourceId: 40, quantity: 2, name: "Charm" },
          { resourceId: 41, quantity: 3, name: null },
          { resourceId: 42, quantity: 4, name: null },
          { resourceId: 44, quantity: 6, name: null }
        ]
      }
    ]);
  });

  it("asks every material name once, from lessons, side stories and rewards", async () => {
    await run();
    expect(raw.fetchMaterialNames).toHaveBeenCalledWith("jp", [40, 41, 42, 44, 3, 50]);
  });

  it("lists master rank rewards by rank and names their materials", async () => {
    const extras = await run();
    expect(raw.fetchCardRewardBoxes).toHaveBeenCalledWith(
      "jp",
      "master_lesson_reward",
      [501, 502],
      "street"
    );
    expect(extras.masterLessonRewards[1]).toEqual([
      expect.objectContaining({ resourceType: "material", resourceId: 50, resourceName: "Gem" })
    ]);
    expect(Object.keys(extras.masterLessonRewards)).toEqual(["1", "2"]);
  });

  it("reads each side story reward box once and leaves non-material rewards unnamed", async () => {
    const extras = await run();
    expect(raw.fetchCardRewardBoxes).toHaveBeenCalledWith(
      "jp",
      "episode_reward",
      [601, 602],
      "street"
    );
    expect(extras.episodeRewards[601].map((item) => item.resourceName)).toEqual([null, null]);
    expect(extras.episodeItems["12"].rewardBoxIds).toEqual([601, 602]);
    expect(extras.materialNames).toEqual({ 3: "Wish Piece", 40: "Charm", 50: "Gem" });
  });

  it("names the cut-in song and the character's highest rank", async () => {
    const extras = await run();
    expect(extras.cutInMusic).toEqual({ id: 74, title: "Tell Your World" });
    expect(extras.maxCharacterRank).toBe(160);
    expect(sdk.getCharacterRanksByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({ query: { character_id: 21, page: 1, page_size: 1 } })
    );
  });

  it("uses the character's unit for costume thumbnails when the card has no support unit", async () => {
    await run(card({ supportUnit: "none" }));
    expect(raw.fetchCardRewardBoxes).toHaveBeenCalledWith(
      "jp",
      "episode_reward",
      [601, 602],
      "piapro"
    );
  });

  it("answers rank 1 and asks for no ranks for a card without a character", async () => {
    const extras = await run(card({ character: null, supportUnit: null }));
    expect(extras.maxCharacterRank).toBe(1);
    expect(sdk.getCharacterRanksByRegionList).not.toHaveBeenCalled();
    expect(raw.fetchCardRewardBoxes).toHaveBeenCalledWith("jp", "episode_reward", [601, 602], null);
    expect(extras.masterLessons[0].costs.map((cost) => cost.resourceId)).toEqual([40]);
  });

  it("answers rank 1 when the rank count is missing", async () => {
    sdk.getCharacterRanksByRegionList.mockResolvedValue({ data: { pagination: { total: 0 } } });
    expect((await run()).maxCharacterRank).toBe(1);
    sdk.getCharacterRanksByRegionList.mockResolvedValue({ data: undefined });
    expect((await run()).maxCharacterRank).toBe(1);
  });

  it("has no cut-in song when the card has none or the song has no title", async () => {
    raw.fetchCardCutInMusicId.mockResolvedValue(null);
    expect((await run()).cutInMusic).toBeNull();
    expect(sdk.getMusicsByRegionById).not.toHaveBeenCalled();

    raw.fetchCardCutInMusicId.mockResolvedValue(74);
    sdk.getMusicsByRegionById.mockResolvedValue({ data: {} });
    expect((await run()).cutInMusic).toBeNull();
  });

  it("has no trained skill when the card has none or its row is missing", async () => {
    raw.fetchCardRawExtras.mockResolvedValue(
      new Map([[100, { power: 1, specialTrainingSkillId: null, specialTrainingSkillName: null }]])
    );
    expect((await run()).trainedSkill).toBeNull();
    expect(raw.fetchRawSkill).not.toHaveBeenCalled();

    raw.fetchCardRawExtras.mockResolvedValue(
      new Map([[100, { power: 1, specialTrainingSkillId: 77, specialTrainingSkillName: null }]])
    );
    raw.fetchRawSkill.mockResolvedValue(null);
    expect((await run()).trainedSkill).toBeNull();
  });

  it("degrades each part to empty on its own when its source fails", async () => {
    for (const source of Object.values(raw)) source.mockRejectedValue(new Error("down"));
    sdk.getCharacterRanksByRegionList.mockRejectedValue(new Error("down"));

    await expect(run(card({ rarityType: null }))).resolves.toEqual({
      trainedSkill: null,
      masterLessons: [],
      masterLessonRewards: {},
      episodeRewards: {},
      episodeItems: {},
      materialNames: {},
      cutInMusic: null,
      maxCharacterRank: 1
    });
    expect(raw.fetchCardMasterLessons).toHaveBeenCalledWith("jp", "");
  });

  it("keeps the rest when the song title or skill row fails", async () => {
    sdk.getMusicsByRegionById.mockRejectedValue(new Error("down"));
    raw.fetchRawSkill.mockRejectedValue(new Error("down"));
    const extras = await run();
    expect(extras.cutInMusic).toBeNull();
    expect(extras.trainedSkill).toBeNull();
    expect(extras.maxCharacterRank).toBe(160);
  });
});
