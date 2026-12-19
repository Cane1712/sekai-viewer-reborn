import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { fadeCameraBlur } from "./studio-camera.js";

/** Effect 38, the game's BlurIn: blurs the studio camera (background and characters). */
export default async function FullScreenTextShow(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/FullScreenTextShow",
    action,
    action_detail
  );
  await fadeCameraBlur(controller, true, action_detail.Duration);
}
