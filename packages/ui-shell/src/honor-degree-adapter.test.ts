import { describe, expect, it } from "vitest";
import { buildHonorDegreeLayout } from "./honor-degree";
import {
  getCharacterHonorStyleOptions,
  getLiveMasterPreviewRequirement,
  toCatalogueBondsHonorDegree,
  toCatalogueHonorDegree,
  type BondsHonor,
  type Honor,
  type HonorGroupMetadata
} from "./honor-degree-adapter";

const group: HonorGroupMetadata = {
  id: 1,
  name: null,
  honorType: "achievement",
  backgroundAssetBundleName: null,
  frameName: null
};

const level = (value: number, honorRarity: string, assetBundleName: string) => ({
  level: value,
  honorRarity,
  assetBundleName,
  honorId: 1,
  bonus: null,
  description: null
});

const liveMasterHonor: Honor = {
  id: 1,
  name: "Full Combo",
  assetBundleName: "master",
  group: null,
  groupId: 1,
  honorMissionType: "master_full_combo",
  honorRarity: null,
  honorType: null,
  honorTypeId: null,
  seq: null,
  levels: [level(1, "low", "fc_low"), level(3, "high", "fc_high")]
};

describe("honor degree adapter", () => {
  it("shows the catalogue's first level when no player level is given", () => {
    expect(toCatalogueHonorDegree(liveMasterHonor, group).main).toMatchObject({
      kind: "normal",
      honorType: "live-master",
      assetBundleName: "fc_low",
      rarity: 0,
      level: 1
    });
  });

  it("uses a player's level for its rarity and Live Master art", () => {
    expect(toCatalogueHonorDegree(liveMasterHonor, group, 3, 42).main).toMatchObject({
      assetBundleName: "fc_high",
      rarity: 2,
      level: 3,
      liveMaster: {
        scroll: { bundlePath: "honor/fc_high", resourceName: "scroll.png" },
        clearCount: 42
      }
    });
  });

  it("keeps a held level that has no level entry without inventing its art", () => {
    expect(toCatalogueHonorDegree(liveMasterHonor, group, 9).main).toMatchObject({
      assetBundleName: "fc_low",
      level: 9
    });
  });

  it("draws a medal and restarts the dots on the second JP character style", () => {
    const characterGroup = { ...group, honorType: "character" };
    const honor: Honor = {
      ...liveMasterHonor,
      honorMissionType: null,
      honorRarity: "highest",
      levels: [
        level(1, "highest", "base"),
        { ...level(11, "highest", "base"), description: "\u30e9\u30f3\u30af\u3092180\u307e\u3067" }
      ]
    };
    expect(getCharacterHonorStyleOptions(honor, characterGroup, "jp")).toEqual([
      { id: 10101, seq: 1, requiredLevel: 1 },
      { id: 10102, seq: 2, requiredLevel: 11 }
    ]);
    const options = { region: "jp", backgroundId: 10102, wordId: 10102, cataloguePreview: true };
    const locked = toCatalogueHonorDegree(honor, characterGroup, 1, null, options);
    const unlocked = toCatalogueHonorDegree(honor, characterGroup, 11, null, options);
    const draw = (degree: typeof locked.main, slot: "main" | "sub1") =>
      buildHonorDegreeLayout(degree, (bundle, sprite) => `${bundle}/${sprite}`, slot).layers;
    expect(draw(locked.main, "main").find(({ name }) => name === "body")?.href).toBe(
      "honor_background/honor_bg_style_01_01/degree_main.png"
    );
    expect(draw(locked.main, "main").some(({ name }) => name === "medal")).toBe(false);
    expect(draw(unlocked.main, "main").find(({ name }) => name === "word")?.href).toBe(
      "honor_word/honor_word_01_02_04"
    );
    const subLayers = draw(unlocked.sub, "sub1");
    expect(subLayers.find(({ name }) => name === "medal")?.href).toBe(
      "honor_medal/medal/icon_degree_medal1"
    );
    expect(subLayers.filter(({ name }) => name.startsWith("level"))).toHaveLength(1);
    expect(subLayers.some(({ name }) => name === "word")).toBe(false);
    expect(getCharacterHonorStyleOptions(honor, characterGroup, "en")).toEqual([]);
  });

  it.each([
    ["low", 25, "01"],
    ["middle", 75, "02"],
    ["high", 125, "03"]
  ])("uses the rank-5 style for %s previews and honors equipped IDs", (rarity, rank, suffix) => {
    const characterGroup = { ...group, honorType: "character" };
    const honor: Honor = {
      ...liveMasterHonor,
      honorMissionType: null,
      honorRarity: rarity,
      levels: [{ ...level(5, rarity, "base"), description: `ランクを${rank}まで上げよう。` }]
    };
    expect(getCharacterHonorStyleOptions(honor, characterGroup, "jp")).toEqual([
      { id: 10101, seq: 1, requiredLevel: 5 }
    ]);
    const options = { region: "jp", backgroundId: 10102, wordId: 10102 };
    const preview = toCatalogueHonorDegree(honor, characterGroup, 5, null, {
      ...options,
      cataloguePreview: true
    }).main;
    const equipped = toCatalogueHonorDegree(honor, characterGroup, 5, null, options).main;
    expect(preview).toMatchObject({
      characterStyle: {
        background: { bundlePath: "honor_background/honor_bg_style_01_01" },
        word: { resourceName: `honor_word_01_01_${suffix}` }
      }
    });
    expect(equipped).toMatchObject({
      characterStyle: {
        background: { bundlePath: "honor_background/honor_bg_style_02_01" },
        word: { resourceName: `honor_word_01_02_${suffix}` }
      }
    });
  });

  it("restores a repeated Live MASTER requirement and draws the selected count and stars", () => {
    const honor: Honor = {
      ...liveMasterHonor,
      levels: liveMasterHonor.levels.map((entry) => ({ ...entry, description: "Clear 5 songs" }))
    };
    const renderAt = (selected: number, clearCount: number | null) =>
      toCatalogueHonorDegree(honor, group, selected, clearCount, {
        region: "cn",
        cataloguePreview: true
      }).main;
    expect(getLiveMasterPreviewRequirement(honor, honor.levels[1])).toBe("Clear 20 songs");
    expect(renderAt(1, null)).toMatchObject({ liveMaster: { clearCount: 5 } });
    expect(renderAt(3, null)).toMatchObject({ liveMaster: { clearCount: 20 } });
    expect(renderAt(3, 0)).toMatchObject({ liveMaster: { clearCount: 0 } });
    expect(renderAt(9, null)).toMatchObject({ liveMaster: { clearCount: null } });
    const { layers } = buildHonorDegreeLayout(
      renderAt(3, null),
      (bundle, sprite) => `${bundle}/${sprite}`
    );
    expect(layers.filter(({ name }) => name.startsWith("live-master-star-on"))).toHaveLength(3);
    expect(
      layers.filter(({ name }) => name.startsWith("live-master-digit")).map(({ href }) => href)
    ).toEqual(["local/live-master/number_2", "local/live-master/number_0"]);
  });

  it("applies the chosen level, word and side swap to a Bonds honor", () => {
    const honor: BondsHonor = {
      id: 10,
      bondsGroupId: 1,
      name: "Pair",
      honorRarity: "high",
      levels: [{ level: 1, description: null }],
      words: [
        { id: 1, seq: 1, assetBundleName: "word_a", name: null, description: null },
        { id: 2, seq: 2, assetBundleName: "word_b", name: null, description: null }
      ],
      units: [
        { id: 1, gameCharacterId: 1, unit: "light_sound", colorCode: "#111111" },
        { id: 2, gameCharacterId: 2, unit: "light_sound", colorCode: "#222222" }
      ],
      configurableUnitVirtualSinger: false
    };
    expect(
      toCatalogueBondsHonorDegree(
        honor,
        { wordId: 2, reverse: true, unitVirtualSinger: false },
        null,
        3
      ).main
    ).toMatchObject({
      kind: "bonds",
      reverse: true,
      level: 3,
      word: { bundlePath: "bonds_honor/word", resourceName: "word_b_03" }
    });
  });
});
