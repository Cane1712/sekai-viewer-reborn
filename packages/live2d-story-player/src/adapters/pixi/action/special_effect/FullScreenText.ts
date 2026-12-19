import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import { SnippetAction, SpecialEffectType } from "../../../../model/scenario-types.js";
import { Live2DAssetType } from "../../player-types.js";
import handleDetachedPromise from "./handle-detached-promise.js";

/** The letterbox and dimmed base image come in over 1.0 s on the first page. */
export const FULLSCREEN_TEXT_FRAME_MS = 1000;
/** Wait after the letterbox before the first page's text. */
export const FULLSCREEN_TEXT_TEXT_DELAY_MS = 500;
/** The text fades out over 1.0 s after the last page. */
export const FULLSCREEN_TEXT_FADE_MS = 1000;

const isFullScreenText = (controller: Live2DController, step: number): boolean => {
  const snippet = controller.scenarioData.Snippets?.[step];
  return (
    snippet?.Action === SnippetAction.SpecialEffect &&
    controller.scenarioData.SpecialEffectData[snippet.ReferenceIndex]?.EffectType ===
      SpecialEffectType.FullScreenText
  );
};

export default async function FullScreenText(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "SpecialEffect/FullScreenText", action, action_detail);
  // A run of adjacent FullScreenText snippets shares one letterbox: the first page brings it in,
  // the last page's text fades out when playback moves on.
  const step = controller.scenarioData.Snippets?.indexOf(action) ?? -1;
  const first_page = step < 0 || !isFullScreenText(controller, step - 1);
  const last_page = step < 0 || !isFullScreenText(controller, step + 1);
  const layer = controller.layers.fullscreen_text;

  const sound = controller.scenarioResource.audio.find(
    (s) => s.identifier === action_detail.StringValSub && s.type === Live2DAssetType.Talk
  );
  // Silent replays and skip mode play no voices, as for talk lines.
  if (sound && !controller.replay_silent && !controller.animate.fast) {
    controller.stop_sounds([Live2DAssetType.Talk]);
    const inst = sound.data;
    controller.audioAdapter.setVolume(inst, controller.settings.voice_volume);
    controller.audioAdapter.play(inst);
  } else if (!sound) {
    controller.logger.warn("Live2DController", `${action_detail.StringValSub} not loaded, skip.`);
    controller.events.emit("warn", `${action_detail.StringValSub} not loaded, skip.`);
  }
  // Host-provided text policy; falls back to the original scenario text.
  const resolved = controller.resolveText(
    "fullscreen",
    action.ReferenceIndex,
    action_detail.StringVal
  );
  const displayText = resolved.displayText;
  const translatedDisplayText = resolved.translatedText;

  if (first_page) {
    await layer.show(FULLSCREEN_TEXT_FRAME_MS);
    await controller.animate.delay(FULLSCREEN_TEXT_TEXT_DELAY_MS);
  }
  if (controller.settings.text_animation && !controller.animate.fast) {
    await layer.animate(displayText, translatedDisplayText);
  } else {
    handleDetachedPromise(
      layer.draw(displayText, translatedDisplayText),
      controller,
      action,
      "FullScreenText",
      "draw"
    );
  }
  layer.close_pending = last_page;
}
