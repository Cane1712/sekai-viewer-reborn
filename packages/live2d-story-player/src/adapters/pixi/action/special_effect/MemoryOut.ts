import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { setCameraColorEffect } from "./studio-camera.js";

/** Effect 28, the game's SepiaOut. */
export default async function MemoryOut(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/MemoryOut", action, action_detail);
  setCameraColorEffect(controller, null);
}
