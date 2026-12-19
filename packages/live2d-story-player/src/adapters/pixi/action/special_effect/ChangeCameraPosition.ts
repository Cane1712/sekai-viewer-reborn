import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { outQuad } from "../../animation/ease.js";

/**
 * Effect 42, the game's CameraMove: StringVal "x,y" in 1920x1080 base px, moved to over Duration
 * with OutQuad, kept in skip mode.
 */
export default async function ChangeCameraPosition(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/ChangeCameraPosition",
    action,
    action_detail
  );
  const from = [...controller.camera.position];
  const to = [
    Number.parseFloat(action_detail.StringVal.split(",")[0]) / 1920,
    Number.parseFloat(action_detail.StringVal.split(",")[1]) / 1080
  ];

  await controller.animate.progress_wrapper(
    (progress) => {
      const eased = outQuad(progress);
      controller.camera.position[0] = from[0] + (to[0] - from[0]) * eased;
      controller.camera.position[1] = from[1] + (to[1] - from[1]) * eased;
      controller.set_style();
    },
    action_detail.Duration * 1000,
    { unscaled: true }
  );
}
