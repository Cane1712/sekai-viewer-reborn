import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";
import { SEKAI_OUT_FADE_DELAY_MS } from "./sekai-fade.js";

export default async function SekaiOutCenter(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/SekaiOutCenter", action, action_detail);
  const duration = action_detail.Duration * 1000;
  handleDetachedPromise(
    controller.layers.fullcolor.draw(0xffffff),
    controller,
    action,
    "SekaiOutCenter",
    "fullcolor draw"
  );
  // The screen turns white after 0.5 s (the game's colour fader delay).
  handleDetachedPromise(
    controller.animate
      .delay(controller.animate.scaled(SEKAI_OUT_FADE_DELAY_MS))
      .then(() => controller.layers.fullcolor.show(duration, true)),
    controller,
    action,
    "SekaiOutCenter",
    "fullcolor show"
  );
  // The pattern runs on its own ticker, so skip mode halves its time here.
  await controller.layers.sekai.draw("out_center", controller.animate.scaled(duration));
}
