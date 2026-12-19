import { describe, expect, it } from "vitest";
import {
  chibiAnimationLabel,
  costumeParts,
  expressionLabel,
  filterGroups,
  groupItems,
  groupParameters,
  live2dMotionLabel,
  parameterGroup,
  parameterLabel,
  pickerGroups
} from "./model-labels.js";

describe("model labels", () => {
  it("splits Live2D motions into set and gesture", () => {
    expect(live2dMotionLabel("w-cute11-tilthead")).toEqual({
      group: "cute",
      label: "tilthead · 11"
    });
    expect(live2dMotionLabel("w-cool09normal15-tilthead02")).toEqual({
      group: "cool",
      label: "tilthead 02 · 09"
    });
    expect(live2dMotionLabel("w-adult-shakehand01")).toEqual({
      group: "adult",
      label: "shakehand 01"
    });
    expect(live2dMotionLabel("idle")).toEqual({ group: "", label: "idle" });
  });

  it("splits expressions into face set and name", () => {
    expect(expressionLabel("face_band_smile_07")).toEqual({ group: "band", label: "smile 07" });
    expect(expressionLabel("face_closeeye_02")).toEqual({ group: "", label: "closeeye 02" });
    expect(expressionLabel("face_band_serious01")).toEqual({ group: "band", label: "serious 01" });
  });

  it("splits chibi animations into set and action, marking the back view", () => {
    expect(chibiAnimationLabel("v2_w_cute_joy01_f")).toEqual({ group: "cute", label: "joy 01" });
    expect(chibiAnimationLabel("v2_w_normal_walk01_b")).toEqual({
      group: "normal",
      label: "walk 01 ↑"
    });
    expect(chibiAnimationLabel("v2_pose_defaultb")).toEqual({ group: "", label: "pose defaultb" });
  });

  it("groups in first-seen order and filters by set or name", () => {
    const groups = groupItems(
      ["w-cute01-nod", "w-cool02-pose", "w-cute02-glad"],
      live2dMotionLabel
    );
    expect(groups.map((group) => [group.key, group.items.length])).toEqual([
      ["cute", 2],
      ["cool", 1]
    ]);
    expect(filterGroups(groups, "cool")).toEqual([groups[1]]);
    expect(filterGroups(groups, "GLAD")).toEqual([
      { key: "cute", items: [{ name: "w-cute02-glad", label: "glad · 02" }] }
    ]);
    expect(filterGroups(groups, " ")).toEqual(groups);
    expect(
      groupItems(["n_general_wait_01_f", "v2_n_general_wait_01_f"], chibiAnimationLabel)
    ).toEqual([{ key: "general", items: [{ name: "n_general_wait_01_f", label: "wait 01" }] }]);
  });

  it("reads costume words and numbers", () => {
    expect(costumeParts("school01")).toEqual([{ word: "school", raw: "school", number: "01" }]);
    expect(costumeParts("april2025 school")).toEqual([
      { word: "april", raw: "april", number: "2025" },
      { word: "school", raw: "school", number: "" }
    ]);
    expect(costumeParts("normalblack")).toEqual([
      { word: "normal", raw: "normal", number: "" },
      { word: "black", raw: "black", number: "" }
    ]);
    expect(costumeParts("bandblack")[0]).toEqual({ word: "band", raw: "band", number: "" });
    expect(costumeParts("igs princess")).toEqual([
      { word: null, raw: "igs", number: "" },
      { word: null, raw: "princess", number: "" }
    ]);
  });

  it("names and groups Live2D parameters", () => {
    expect(parameterLabel("ParamEyeLOpen")).toBe("Eye L Open");
    expect(parameterLabel("ParamAngleX")).toBe("Angle X");
    expect(parameterLabel("ParamHairBack2")).toBe("Hair Back 2");
    expect(parameterGroup("ParamAngleZ")).toBe("head");
    expect(parameterGroup("ParamEyeballX")).toBe("eyes");
    expect(parameterGroup("ParamHandLA")).toBe("arms");
    expect(parameterGroup("ParamSkirtFuwa")).toBe("sway");
    expect(parameterGroup("ParamSomethingNew")).toBe("other");
    const params = [
      "ParamMouthOpenY",
      "ParamAngleX",
      "Param_Angle_Rotation_1_ArtMesh181",
      "ParamEyeLOpen"
    ].map((id) => ({ id }));
    expect(groupParameters(params, "")).toEqual([
      { key: "head", items: [{ id: "ParamAngleX", index: 1, label: "Angle X" }] },
      { key: "eyes", items: [{ id: "ParamEyeLOpen", index: 3, label: "Eye L Open" }] },
      { key: "mouth", items: [{ id: "ParamMouthOpenY", index: 0, label: "Mouth Open Y" }] }
    ]);
    expect(groupParameters(params, "eye l").map(({ key }) => key)).toEqual(["eyes"]);
  });

  it("shows a picker's chosen set, or every set's matches while filtering", () => {
    const groups = groupItems(
      ["w-cute11-tilthead", "w-cute12-nod", "w-cool09-tilthead02", "w-cool10-wave"],
      live2dMotionLabel
    );
    expect(pickerGroups(groups, "cool", "")).toEqual([groups[1]]);
    // Without a set, or one the model lacks, the first.
    expect(pickerGroups(groups, undefined, "")).toEqual([groups[0]]);
    expect(pickerGroups(groups, "sad", " ")).toEqual([groups[0]]);
    expect(pickerGroups(groups, "cool", "TILT")).toEqual([
      { key: "cute", items: [{ name: "w-cute11-tilthead", label: "tilthead · 11" }] },
      { key: "cool", items: [{ name: "w-cool09-tilthead02", label: "tilthead 02 · 09" }] }
    ]);
    expect(pickerGroups([], undefined, "")).toEqual([]);
  });
});
