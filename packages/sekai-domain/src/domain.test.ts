import { describe, expect, it, vi } from "vitest";
import {
  buildMasterApiUrl,
  characterColor,
  daysUntil,
  parseBirthday,
  unitOfCharacter,
  canTrain,
  trainedOnly,
  createAssetUrls,
  createMasterApi,
  formatRegionList,
  formatSkillDescription,
  isNotFound,
  isRegion,
  masterApiV1BaseUrl,
  musicAssetServer,
  rarityStars,
  toCard,
  toCardPowers
} from "./index.js";

const rawCard = {
  id: 1,
  prefix: "クールだけど友達想い",
  assetbundleName: "res001_no001",
  attr: "cool",
  cardRarity: { cardRarityType: "rarity_1", maxLevel: 20, maxSkillLevel: 4 },
  cardSkillName: "足元の小さな花",
  cardSupply: { cardSupplyType: "normal" },
  character: { id: 1, firstName: "星乃", givenName: "一歌", unit: "light_sound" },
  initialSpecialTrainingStatus: "not_doing",
  releaseAt: 1601391600000,
  supportUnit: "none",
  skill: {
    description: "{{1;d}}秒間  スコアが{{1;v}}%UPする",
    descriptionSpriteName: "score_up",
    skillEffects: [
      {
        id: 1,
        skillEffectType: "score_up",
        skillEffectDetails: [
          { level: 2, activateEffectDuration: 5, activateEffectValue: 25 },
          { level: 1, activateEffectDuration: 5, activateEffectValue: 20 }
        ]
      }
    ]
  }
};

describe("regions", () => {
  it("knows the five regions in order", () => {
    expect(isRegion("tw")).toBe(true);
    expect(isRegion("xx")).toBe(false);
    expect(formatRegionList(["kr", "en", "tw"])).toBe("EN / TW / KR");
  });
});

describe("master api", () => {
  it("adds /api/v1 once and drops empty query values", () => {
    expect(masterApiV1BaseUrl("https://api.test/")).toBe("https://api.test/api/v1");
    expect(masterApiV1BaseUrl("https://api.test/api/v1")).toBe("https://api.test/api/v1");
    expect(buildMasterApiUrl("https://api.test", "/cards/jp/list", { page: 2, name: "" })).toBe(
      "https://api.test/api/v1/cards/jp/list?page=2"
    );
  });

  it("returns the JSON object and reports failures with their status", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      String(input).includes("missing")
        ? new Response("{}", { status: 404 })
        : Response.json({ items: [] })
    );
    const api = createMasterApi({ baseUrl: "https://api.test", fetch });
    await expect(api.get("cards/jp/list")).resolves.toEqual({ items: [] });
    const error = await api.get("missing").catch((caught: unknown) => caught);
    expect(isNotFound(error)).toBe(true);
    await expect(createMasterApi({ baseUrl: "", fetch }).get("x")).rejects.toThrow(/configured/);
  });
});

describe("assets", () => {
  const assets = createAssetUrls("/storage");

  it("builds bucket URLs and returns null without a bundle", () => {
    expect(assets.cardThumbnail("res001_no001", true)).toBe(
      "/storage/sekai-jp-assets/thumbnail/chara/res001_no001_after_training.webp"
    );
    expect(assets.eventBanner("event_a", "tw")).toBe(
      "/storage/sekai-tc-assets/home/banner/event_a/event_a.webp"
    );
    expect(assets.musicJacket("")).toBeNull();
    expect(createAssetUrls("https://storage.test/").stamp("s1")).toBe(
      "https://storage.test/sekai-jp-assets/stamp/s1/s1.webp"
    );
    expect(assets.musicChart("en", 7, "master")).toBe(
      "/storage/sekai-music-charts/en/0007/master.png"
    );
    expect(assets.characterTrim(21)).toBe(
      "/storage/sekai-jp-assets/character/character_trim/chr_trim_21.webp"
    );
  });

  it("builds the card art and gacha background variants", () => {
    expect(assets.cardSmall("res001_no001", true)).toBe(
      "/storage/sekai-jp-assets/character/member_small/res001_no001/card_after_training.webp"
    );
    expect(assets.cardDeckCutout("res001_no001", false, "tw")).toBe(
      "/storage/sekai-tc-assets/character/member_cutout/res001_no001/normal.webp"
    );
    expect(assets.cardGachaArt("res021_no002", false)).toBe(
      "/storage/sekai-jp-assets/character/member_gacha/res021_no002/normal.webp"
    );
    expect(assets.gachaBackgroundPlain("ab_gacha_971", 971)).toBe(
      "/storage/sekai-jp-assets/gacha/ab_gacha_971/screen/texture/bg_gacha971.webp"
    );
    expect(assets.cardSmall(null, false)).toBeNull();
  });

  it("reads JP music assets unless the song is region-exclusive", () => {
    expect(musicAssetServer("tw", ["jp", "tw"])).toBe("jp");
    expect(musicAssetServer("tw", ["tw"])).toBe("tw");
  });
});

describe("cards", () => {
  it("normalizes a card", () => {
    const card = toCard(rawCard);
    expect(card).toMatchObject({
      id: 1,
      rarity: "rarity_1",
      characterId: 1,
      supplyType: "normal",
      initialTrained: false,
      skill: { name: "足元の小さな花", kind: "score_up", maxLevel: 4 }
    });
    expect(card?.skill?.effects[0]?.details.map((detail) => detail.level)).toEqual([1, 2]);
    expect(toCard({ prefix: "no id" })).toBeNull();
  });

  it("counts stars and knows which rarities train", () => {
    expect(rarityStars("rarity_4")).toBe(4);
    expect(rarityStars("rarity_birthday")).toBe(1);
    expect(rarityStars(null)).toBe(0);
    expect(canTrain("rarity_3")).toBe(true);
    expect(canTrain("rarity_birthday")).toBe(false);
    expect(trainedOnly({ rarity: "rarity_4", initialTrained: true })).toBe(true);
    expect(trainedOnly({ rarity: "rarity_4", initialTrained: false })).toBe(false);
    expect(trainedOnly({ rarity: "rarity_2", initialTrained: true })).toBe(false);
    expect(trainedOnly({ rarity: "rarity_3" })).toBe(false);
  });

  it("groups parameters by level", () => {
    expect(
      toCardPowers({
        cardParameters: [
          { cardLevel: 1, cardParameterType: "param1", power: 10 },
          { cardLevel: 1, cardParameterType: "param2", power: 20 },
          { cardLevel: 1, cardParameterType: "param3", power: 30 }
        ]
      })
    ).toEqual([{ level: 1, performance: 10, technique: 20, stamina: 30 }]);
  });

  it("reads the per-parameter lists of TW, KR and CN", () => {
    expect(
      toCardPowers({ cardParameters: { param1: [10, 11], param2: [20, 21], param3: [30, 31] } })
    ).toEqual([
      { level: 1, performance: 10, technique: 20, stamina: 30 },
      { level: 2, performance: 11, technique: 21, stamina: 31 }
    ]);
  });

  it("fills the skill description for a level", () => {
    const card = toCard(rawCard);
    const skill = card?.skill;
    expect(skill).toBeTruthy();
    if (!skill) return;
    expect(formatSkillDescription({ skill, skillLevel: 2 })).toBe("5秒間  スコアが25%UPする");
    expect(formatSkillDescription({ skill, skillLevel: 9 })).toBe("5秒間  スコアが25%UPする");
  });
});

describe("characters", () => {
  it("maps characters to units and colors", () => {
    expect(unitOfCharacter(20)).toBe("school_refusal");
    expect(unitOfCharacter(26)).toBe("piapro");
    expect(unitOfCharacter(99)).toBeNull();
    expect(characterColor(1)).toBe("#33aaee");
    expect(characterColor(null)).toBe("#33ccbb");
  });

  it("reads birthdays in the regions' formats", () => {
    expect(parseBirthday("8月11日")).toEqual({ month: 8, day: 11 });
    expect(parseBirthday("August 27")).toEqual({ month: 8, day: 27 });
    expect(parseBirthday("Birthday: Aug. 27th")).toEqual({ month: 8, day: 27 });
    expect(parseBirthday("Smarch 3")).toBeNull();
    expect(parseBirthday("someday")).toBeNull();
    expect(parseBirthday("12/25")).toEqual({ month: 12, day: 25 });
    expect(parseBirthday("soon")).toBeNull();
  });

  it("counts days to the next birthday in the region's calendar", () => {
    const now = Date.UTC(2026, 11, 15, 3); // 12/15 12:00 JST
    expect(daysUntil({ month: 12, day: 15 }, now)).toBe(0);
    expect(daysUntil({ month: 12, day: 25 }, now)).toBe(10);
    expect(daysUntil({ month: 1, day: 1 }, now)).toBe(17);
    expect(daysUntil({ month: 12, day: 14 }, now)).toBe(364);
  });
});
