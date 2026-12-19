import { ColorMatrixFilter } from "pixi.js";
import type { ColorMatrix } from "pixi.js";
import type { Live2DController } from "../../Live2DController.js";

/** The game's ambient model colours (JP 7.1.1 `ScenarioPlayer.SetAmbientColor`), set instantly. */
export const AMBIENT_COLORS = {
  normal: [1, 1, 1],
  evening: [0.99, 0.9, 0.8],
  night: [0.83, 0.86, 0.91]
} satisfies Record<string, [number, number, number]>;

/** Tints every character model by `color`; Normal leaves them untinted. */
export const setAmbientColor = (
  controller: Live2DController,
  [r, g, b]: [number, number, number]
) => {
  let filter: ColorMatrixFilter | null = null;
  if (r !== 1 || g !== 1 || b !== 1) {
    filter = new ColorMatrixFilter();
    filter.matrix = [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0] as ColorMatrix;
  }
  controller.layers.live2d.set_keyed_filter("ambient_color", filter);
};
