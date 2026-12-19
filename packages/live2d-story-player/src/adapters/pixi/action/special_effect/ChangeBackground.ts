import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { Live2DAssetType } from "../../player-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";

export default async function ChangeBackground(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/ChangeBackground",
    action,
    action_detail
  );
  const bg = controller.scenarioResource.image.find(
    (s) => s.identifier === action_detail.StringValSub && s.type === Live2DAssetType.BackgroundImage
  );
  if (bg) {
    // Duration > 0 cross-fades linearly over Duration (kept in skip mode); otherwise instant.
    const fade_ms = Math.max(action_detail.Duration, 0) * 1000;
    const drawing = Promise.resolve(controller.layers.background.draw(bg.data, fade_ms));
    handleDetachedPromise(drawing, controller, action, "ChangeBackground", "background draw");
    if (fade_ms > 0) await drawing.catch(() => undefined);
  } else {
    controller.events.emit("warn", `${action_detail.StringValSub} not loaded, skip.`);
  }
}
