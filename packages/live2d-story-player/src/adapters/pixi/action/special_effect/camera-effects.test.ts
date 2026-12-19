import { describe, expect, it, vi } from "vitest";

vi.mock("pixi.js", () => ({
  BlurFilter: class {
    constructor(public blur = 8) {}
  },
  ColorMatrixFilter: class {
    matrix: number[] = [];
  }
}));

import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import {
  SnippetAction,
  SnippetProgressBehavior,
  SpecialEffectType
} from "../../../../model/scenario-types.js";
import ChangeCameraZoomLevel from "./ChangeCameraZoomLevel.js";
import DollyZoom, { parseDollyZoomParams } from "./DollyZoom.js";
import { cameraBlurSize } from "./studio-camera.js";

const action: Snippet = {
  Action: SnippetAction.SpecialEffect,
  ProgressBehavior: SnippetProgressBehavior.WaitUnitilFinished,
  ReferenceIndex: 0,
  Delay: 0
};

const createController = (detail: {
  StringVal: string;
  StringValSub?: string;
  Duration: number;
}) => {
  const frames: ((progress: number) => void)[] = [];
  let zoom = 1;
  const background = {
    get_zoom: vi.fn(() => zoom),
    set_zoom: vi.fn((value: number) => {
      zoom = value;
    })
  };
  const controller = {
    scenarioData: {
      SpecialEffectData: [
        { EffectType: SpecialEffectType.DollyZoom, StringValSub: "", IntVal: 0, ...detail }
      ]
    },
    layers: { background },
    logger: { log: vi.fn(), warn: vi.fn() },
    camera: { scale: [1, 1] },
    set_style: vi.fn(),
    animate: {
      progress_wrapper: vi.fn(async (apply: (progress: number) => void) => {
        frames.push(apply);
        apply(0);
      })
    }
  } as unknown as Live2DController;
  return { controller, background, frames };
};

describe("DollyZoom StringVal", () => {
  it.each([
    ["Zoom:1.2,Blur:0.5,Dist:3", { zoom: 1.2, blur: 0.5, dist: 3 }],
    ["zoom：0.8, BLUR：1", { zoom: 0.8, blur: 1, dist: undefined }],
    [" ZOOM:2 ", { zoom: 2, blur: undefined, dist: undefined }]
  ])("reads %s", (value, expected) => {
    expect(parseDollyZoomParams(value)).toEqual(expected);
  });

  it.each(["", "Blur:0.5,Dist:3", "Zoom:abc", "Zoom"])(
    "rejects %s without a usable Zoom",
    (value) => {
      expect(parseDollyZoomParams(value)).toBeNull();
    }
  );
});

describe("DollyZoom effect", () => {
  it("scales the background to Zoom with the named ease over the unscaled Duration", async () => {
    const { controller, background, frames } = createController({
      StringVal: "Zoom:1.5",
      StringValSub: "InQuad",
      Duration: 2
    });
    await DollyZoom(controller, action);

    expect(controller.animate.progress_wrapper).toHaveBeenCalledWith(expect.any(Function), 2000, {
      unscaled: true
    });
    frames[0]!(0.5);
    expect(background.set_zoom).toHaveBeenLastCalledWith(1.125);
    frames[0]!(1);
    expect(background.set_zoom).toHaveBeenLastCalledWith(1.5);
  });

  it("uses Linear without an ease name", async () => {
    const { controller, background, frames } = createController({
      StringVal: "Zoom:2",
      Duration: 1
    });
    await DollyZoom(controller, action);
    frames[0]!(0.5);
    expect(background.set_zoom).toHaveBeenLastCalledWith(1.5);
  });

  it("finishes without zooming when Zoom is missing", async () => {
    const { controller, background } = createController({ StringVal: "Blur:1", Duration: 1 });
    await DollyZoom(controller, action);
    expect(background.set_zoom).not.toHaveBeenCalled();
    expect(controller.animate.progress_wrapper).not.toHaveBeenCalled();
    expect(controller.logger.warn).toHaveBeenCalledOnce();
  });
});

describe("CameraZoom effect", () => {
  it("eases with OutQuad and completes a running zoom before starting the next", async () => {
    const { controller, frames } = createController({ StringVal: "2", Duration: 1 });
    await ChangeCameraZoomLevel(controller, action);
    frames[0]!(0.5);
    // OutQuad at 0.5 is 0.75: 1 + (2 - 1) * 0.75
    expect(controller.camera.scale).toEqual([1.75, 1.75]);

    controller.scenarioData.SpecialEffectData[0]!.StringVal = "3";
    await ChangeCameraZoomLevel(controller, action);
    // The first zoom jumped to its end (2) and the second starts from there.
    frames[1]!(0.5);
    expect(controller.camera.scale).toEqual([2.75, 2.75]);
    // Late frames of the completed zoom no longer move the camera.
    frames[0]!(1);
    expect(controller.camera.scale).toEqual([2.75, 2.75]);
  });
});

describe("camera blur size", () => {
  it("follows 3 * min(x / Duration, 1) of the eased progress", () => {
    expect(cameraBlurSize(0, 0.5)).toBe(0);
    expect(cameraBlurSize(0.25, 0.5)).toBeCloseTo(1.5);
    expect(cameraBlurSize(1, 0.5)).toBe(3);
    // A Duration over 1 s never reaches the full size (as in the game).
    expect(cameraBlurSize(1, 2)).toBeCloseTo(1.5);
    expect(cameraBlurSize(0, 0)).toBe(3);
  });
});
