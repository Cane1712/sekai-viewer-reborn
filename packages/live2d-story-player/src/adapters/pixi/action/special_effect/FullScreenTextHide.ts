import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { fadeCameraBlur } from "./studio-camera.js";

/** Effect 39, the game's BlurOut: takes the studio camera blur away. */
export default async function FullScreenTextHide(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/FullScreenTextHide",
    action,
    action_detail
  );
  await fadeCameraBlur(controller, false, action_detail.Duration);
}
