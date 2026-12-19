import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { outQuad } from "../../animation/ease.js";
import handleDetachedPromise from "./handle-detached-promise.js";

/** The running zoom per camera; a new zoom completes it first, as the game does. */
const runningZooms = new WeakMap<object, { to: number[]; done: boolean }>();

/**
 * Effect 43, the game's CameraZoom: uniform scale of the scenario root to StringVal over Duration
 * with OutQuad, kept in skip mode.
 */
export default async function ChangeCameraZoomLevel(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/ChangeCameraZoomLevel",
    action,
    action_detail
  );
  const camera = controller.camera;
  const previous = runningZooms.get(camera);
  if (previous && !previous.done) {
    previous.done = true;
    camera.scale[0] = previous.to[0];
    camera.scale[1] = previous.to[1];
  }
  const level = Number.parseFloat(action_detail.StringVal);
  const zoom = { to: [level, level], done: false };
  runningZooms.set(camera, zoom);
  const from = [...camera.scale];
  handleDetachedPromise(
    controller.animate.progress_wrapper(
      (progress) => {
        if (zoom.done) return;
        const eased = outQuad(progress);
        camera.scale[0] = from[0] + (zoom.to[0] - from[0]) * eased;
        camera.scale[1] = from[1] + (zoom.to[1] - from[1]) * eased;
        controller.set_style();
        if (progress >= 1) zoom.done = true;
      },
      action_detail.Duration * 1000,
      { unscaled: true }
    ),
    controller,
    action,
    "ChangeCameraZoomLevel"
  );
}
