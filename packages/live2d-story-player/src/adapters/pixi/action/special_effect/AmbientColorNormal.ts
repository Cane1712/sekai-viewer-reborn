import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { AMBIENT_COLORS, setAmbientColor } from "./ambient-color.js";

export default async function AmbientColorNormal(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log(
    "Live2DController",
    "SpecialEffect/AmbientColorNormal",
    action,
    action_detail
  );
  setAmbientColor(controller, AMBIENT_COLORS.normal);
}
