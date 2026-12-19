import { describe, expect, it } from "vitest";
import {
  adjustBone,
  availableBoneControls,
  boneAdjustments,
  changedControls,
  clampSpeed,
  defaultBoneValues,
  defaultPlayback,
  formatControl
} from "./chibi-controls.js";

const v2Bones = new Set(["eye_scale", "mouth_scale", "shadow_scale", "cheek", "F_head", "F_body"]);

describe("availableBoneControls", () => {
  it("shows a slider only for bones the skeleton has", () => {
    const controls = availableBoneControls((bone) => bone === "eye_scale" || bone === "F_head");
    expect(controls.map(({ key, bone }) => [key, bone])).toEqual([
      ["eyes", "eye_scale"],
      ["head", "F_head"]
    ]);
  });

  it("tilts the body with F_body, else move_body", () => {
    expect(
      availableBoneControls((bone) => v2Bones.has(bone)).find((c) => c.key === "body")?.bone
    ).toBe("F_body");
    expect(availableBoneControls((bone) => bone === "move_body")[0]?.bone).toBe("move_body");
  });
});

describe("boneAdjustments", () => {
  const controls = availableBoneControls((bone) => v2Bones.has(bone));

  it("moves nothing at the defaults", () => {
    expect(boneAdjustments(controls, defaultBoneValues())).toEqual([]);
  });

  it("maps each moved slider to its bone", () => {
    const values = { ...defaultBoneValues(), eyes: 1.2, head: -10 };
    expect(boneAdjustments(controls, values)).toEqual([
      { bone: "eye_scale", kind: "scale", value: 1.2 },
      { bone: "F_head", kind: "rotate", value: -10 }
    ]);
  });

  it("leaves out sliders the skeleton lacks", () => {
    const values = { ...defaultBoneValues(), shadow: 0 };
    expect(
      boneAdjustments(
        availableBoneControls(() => false),
        values
      )
    ).toEqual([]);
  });
});

describe("adjustBone", () => {
  it("multiplies the pose's scale", () => {
    const bone = { rotation: 5, scaleX: 0.5, scaleY: 1 };
    adjustBone(bone, "scale", 1.5);
    expect(bone).toEqual({ rotation: 5, scaleX: 0.75, scaleY: 1.5 });
  });

  it("adds to the pose's rotation", () => {
    const bone = { rotation: 5, scaleX: 1, scaleY: 1 };
    adjustBone(bone, "rotate", -12);
    expect(bone).toEqual({ rotation: -7, scaleX: 1, scaleY: 1 });
  });
});

describe("defaults and reset", () => {
  it("counts the controls away from their defaults", () => {
    expect(changedControls(defaultPlayback, defaultBoneValues())).toBe(0);
    expect(
      changedControls(
        { ...defaultPlayback, speed: 0.5, paused: true, flip: true },
        { ...defaultBoneValues(), mouth: 2 }
      )
    ).toBe(4);
  });

  it("plays at normal speed, looping, unflipped", () => {
    expect(defaultPlayback).toEqual({ speed: 1, paused: false, loop: true, flip: false });
    expect(Object.values(defaultBoneValues())).toEqual([1, 1, 0, 0, 1]);
  });

  it("keeps the speed between 0.25× and 2×", () => {
    expect(clampSpeed(0.1)).toBe(0.25);
    expect(clampSpeed(3)).toBe(2);
    expect(clampSpeed(Number.NaN)).toBe(1);
    expect(clampSpeed(1.5)).toBe(1.5);
  });
});

describe("formatControl", () => {
  it("shows scales in percent, tilts in degrees and the speed as a factor", () => {
    expect(formatControl("scale", 1.25)).toBe("125%");
    expect(formatControl("rotate", -7.6)).toBe("-8°");
    expect(formatControl("speed", 0.25)).toBe("0.25×");
    expect(formatControl("speed", 2)).toBe("2×");
  });
});
