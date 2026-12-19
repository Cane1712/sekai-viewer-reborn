import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";
import { gameShake } from "./game-shake.js";

export default async function ShakeScreen(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/ShakeScreen", action, action_detail);
  const { x, y, time_ms } = gameShake(controller, action_detail.Duration, true);
  // Both layers shake together without holding playback on either animation.
  handleDetachedPromise(
    controller.layers.background.shake(x, y, time_ms),
    controller,
    action,
    "ShakeScreen"
  );
  handleDetachedPromise(
    controller.layers.live2d.shake(x, y, time_ms),
    controller,
    action,
    "ShakeScreen"
  );
}
