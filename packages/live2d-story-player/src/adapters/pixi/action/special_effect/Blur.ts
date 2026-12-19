import { BlurFilter } from "pixi.js";
import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";

/** Effect 44, the game's BackGroundBlur: StringVal "true" blurs the background, "false" clears. */
export default async function Blur(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/Blur", action, action_detail);
  // The game's Gaussian blur material strength is unknown; 1.5 px is the player's earlier value.
  controller.layers.background.set_keyed_filter(
    "background_blur",
    action_detail.StringVal === "true" ? new BlurFilter(1.5) : null
  );
}
