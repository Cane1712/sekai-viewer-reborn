import { describe, expect, it } from "vitest";
import type { ChibiCatalogModel } from "#media-lab/lib/chibi/chibi-catalog.js";
import {
  chibiModelGroups,
  chibiModelOptionLabel,
  chibiModelsInGroup
} from "./chibi-model-groups.js";

describe("chibiModelOptionLabel", () => {
  it("adds the character name so the picker finds a model by it", () => {
    expect(chibiModelOptionLabel("sd_01ichika_normal", "Hoshino Ichika", null)).toBe(
      "sd_01ichika_normal · Hoshino Ichika"
    );
    expect(chibiModelOptionLabel("v2_sd_01ichika_normal", "Hoshino Ichika", "Updated model")).toBe(
      "v2_sd_01ichika_normal · Hoshino Ichika (Updated model)"
    );
    expect(chibiModelOptionLabel("sd_mob001", null, null)).toBe("sd_mob001");
  });
});

describe("chibi model groups", () => {
  const models: ChibiCatalogModel[] = [
    { modelName: "sd_01ichika_normal", family: "main", characterId: 1 },
    { modelName: "v2_sd_01ichika_band", family: "v2", characterId: 1 },
    { modelName: "sd_mob001", family: "mob", characterId: null }
  ];
  const characters = [
    { id: 1, name: "Ichika" },
    { id: 2, name: "Saki" }
  ];

  it("lists all, each character that has models, then the others", () => {
    expect(chibiModelGroups(models, characters)).toEqual([
      { value: "all", name: null, count: 3 },
      { value: "character:1", name: "Ichika", count: 2 },
      { value: "others", name: null, count: 1 }
    ]);
  });

  it("leaves out an empty others group", () => {
    expect(chibiModelGroups(models.slice(0, 2), characters).map((g) => g.value)).toEqual([
      "all",
      "character:1"
    ]);
  });

  it("returns the models of a group; an unknown group keeps all", () => {
    expect(chibiModelsInGroup(models, "character:1")).toHaveLength(2);
    expect(chibiModelsInGroup(models, "character:2")).toHaveLength(0);
    expect(chibiModelsInGroup(models, "others").map((m) => m.modelName)).toEqual(["sd_mob001"]);
    expect(chibiModelsInGroup(models, "all")).toHaveLength(3);
    expect(chibiModelsInGroup(models, "bogus")).toHaveLength(3);
  });
});
