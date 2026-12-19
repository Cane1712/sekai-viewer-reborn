import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { parseDotweenEase } from "../../animation/ease.js";

export interface DollyZoomParams {
  zoom: number;
  /** The game's shader sampling distance. */
  blur?: number;
  /** The game's shader distortion strength factor (distortion = dist * (1 - zoom)). */
  dist?: number;
}

/**
 * Reads the game's DollyZoom StringVal, "Zoom:z,Blur:b,Dist:d": comma-separated pairs, ':' or
 * '：', keys in any case. Null when Zoom is missing or not a number.
 */
export const parseDollyZoomParams = (value: string): DollyZoomParams | null => {
  const values = new Map<string, number>();
  for (const pair of value.split(",")) {
    const [key, raw] = pair.split(/[:：]/);
    if (raw === undefined) continue;
    const number = Number.parseFloat(raw);
    if (Number.isFinite(number)) values.set(key.trim().toLowerCase(), number);
  }
  const zoom = values.get("zoom");
  if (zoom === undefined) return null;
  return { zoom, blur: values.get("blur"), dist: values.get("dist") };
};

/**
 * Effect 45: scales the background to Zoom over Duration with the StringValSub ease (DOTween
 * names, Linear by default), kept in skip mode. The game's distortion shader (Blur, Dist) is not
 * reproduced.
 */
export default async function DollyZoom(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/DollyZoom", action, action_detail);
  const params = parseDollyZoomParams(action_detail.StringVal);
  if (!params) {
    controller.logger.warn(
      "Live2DController",
      `SpecialEffect/DollyZoom without Zoom: ${action_detail.StringVal}`,
      action
    );
    return;
  }
  const ease = parseDotweenEase(action_detail.StringValSub);
  const background = controller.layers.background;
  const from = background.get_zoom();
  await controller.animate.progress_wrapper(
    (progress) => {
      background.set_zoom(from + (params.zoom - from) * ease(progress));
    },
    action_detail.Duration * 1000,
    { unscaled: true }
  );
}
