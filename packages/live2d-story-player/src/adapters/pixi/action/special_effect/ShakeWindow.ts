import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";
import { gameShake } from "./game-shake.js";

export default async function ShakeWindow(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/ShakeWindow", action, action_detail);
  const { x, y, time_ms } = gameShake(controller, action_detail.Duration, false);
  // The window shake overlaps following actions and does not block playback.
  handleDetachedPromise(
    controller.layers.dialog.shake(x, y, time_ms),
    controller,
    action,
    "ShakeWindow"
  );
}
