import { describe, expect, it } from "vitest";
import {
  assetCharacterId,
  characterModels,
  costumeLabel,
  costumeModel,
  defaultModel,
  parseModelList,
  type Live2dListItem
} from "./model-list.js";

const item = (modelBase: string, modelName = modelBase, folder = "main"): Live2dListItem => ({
  modelBase,
  modelName,
  modelPath: `v2/${folder}/x/${modelBase}`,
  modelFile: `${modelName}.model3.json`
});

describe("model list", () => {
  it("finds the model a query names, by its costume or by a version's own name", () => {
    const list = [item("clb01_21miku", "21miku_t1"), item("clb01_21miku", "21miku_t2")];
    const models = characterModels(list, 21);
    expect(costumeModel(list, models, "clb01_21miku")?.modelName).toBe("21miku_t2");
    expect(costumeModel(list, models, "21miku_t1")?.modelName).toBe("21miku_t2");
    expect(costumeModel(list, models, "other")).toBeNull();
    expect(costumeModel(list, models, null)).toBeNull();
  });

  it("reads the character from asset names", () => {
    expect(assetCharacterId("v2_20mizuki_casual")).toBe(20);
    expect(assetCharacterId("clb01_21miku")).toBe(21);
    expect(assetCharacterId("sd_01ichika_normal")).toBe(1);
    expect(assetCharacterId("v2_sd_main")).toBeNull();
    expect(assetCharacterId("sub_mizukisister")).toBeNull();
    expect(assetCharacterId("99xx_normal")).toBeNull();
  });

  it("keeps a character's own models, the last version of each costume", () => {
    const list = parseModelList([
      item("20mizuki_normal", "20mizuki_normal_t03"),
      item("20mizuki_normal", "20mizuki_normal_t04"),
      item("v2_20mizuki_casual"),
      item("v2_20mizuki_school_back", "v2_20mizuki_school_back", "sub"),
      item("01ichika_unit"),
      { modelBase: 1 }
    ]);
    expect(characterModels(list, 20).map((model) => model.modelName)).toEqual([
      "20mizuki_normal_t04",
      "v2_20mizuki_casual"
    ]);
  });

  it("opens with the unit costume, or a Virtual Singer's support unit", () => {
    const mizuki = [item("20mizuki_normal"), item("20mizuki_unit"), item("v2_20mizuki_unit")];
    expect(defaultModel(mizuki)?.modelBase).toBe("v2_20mizuki_unit");
    expect(defaultModel([item("20mizuki_normal"), item("20mizuki_unit")])?.modelBase).toBe(
      "20mizuki_unit"
    );
    const miku = [item("v2_21miku_normal"), item("v2_21miku_band"), item("21miku_band")];
    expect(defaultModel(miku, "light_sound")?.modelBase).toBe("v2_21miku_band");
    expect(defaultModel(miku, "none")?.modelBase).toBe("v2_21miku_normal");
    expect(defaultModel([item("clb01_21miku")])?.modelBase).toBe("clb01_21miku");
    expect(defaultModel([])).toBeNull();
  });

  it("names costumes by their asset names", () => {
    expect(costumeLabel("v2_20mizuki_casual")).toBe("casual");
    expect(costumeLabel("v2_21miku_band_april2026")).toBe("band april2026");
    expect(costumeLabel("sd_01ichika_normal")).toBe("normal");
    expect(costumeLabel("clb01_21miku")).toBe("clb01");
    expect(costumeLabel("v2_20mizuki")).toBe("");
  });
});
