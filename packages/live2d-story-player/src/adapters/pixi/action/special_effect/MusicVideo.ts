import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";

/** Effect 37: the game plays a music video here, which the player cannot; it moves on. */
export default function MusicVideo(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.warn(
    "Live2DController",
    "SpecialEffect/MusicVideo cannot be played, skip.",
    action,
    action_detail
  );
}
