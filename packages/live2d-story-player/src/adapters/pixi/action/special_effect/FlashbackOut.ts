import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { setCameraColorEffect } from "./studio-camera.js";

export default function FlashbackOut(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/FlashbackOut", action, action_detail);
  setCameraColorEffect(controller, null);
}
