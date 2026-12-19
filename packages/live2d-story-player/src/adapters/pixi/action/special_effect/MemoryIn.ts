import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { CAMERA_COLOR_EFFECTS } from "../../animation/camera-effect.js";
import { setCameraColorEffect } from "./studio-camera.js";

/** Effect 27, the game's SepiaIn. */
export default async function MemoryIn(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/MemoryIn", action, action_detail);
  setCameraColorEffect(controller, CAMERA_COLOR_EFFECTS.sepia);
}
