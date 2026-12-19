import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";
import { SEKAI_IN_FADE_DELAY_MS } from "./sekai-fade.js";

export default async function SekaiInCenter(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/SekaiInCenter", action, action_detail);
  const duration = action_detail.Duration * 1000;
  // The white cover clears after 0.25 s (the game's colour fader delay).
  handleDetachedPromise(
    controller.animate
      .delay(controller.animate.scaled(SEKAI_IN_FADE_DELAY_MS))
      .then(() => controller.layers.fullcolor.hide(duration)),
    controller,
    action,
    "SekaiInCenter",
    "fullcolor hide"
  );
  // The pattern runs on its own ticker, so skip mode halves its time here.
  await controller.layers.sekai.draw("in_center", controller.animate.scaled(duration));
}
