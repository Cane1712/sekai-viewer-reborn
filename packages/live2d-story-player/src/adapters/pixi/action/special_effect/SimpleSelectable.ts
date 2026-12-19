import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";

/**
 * Parses the SimpleSelectable payload — choice labels wrapped in 『』 and
 * joined with `/` (e.g. `『もちろん！』/『いつでも見守ってるよ』`). As in the
 * game, fewer than two `/`-separated parts ask for no choice: the list is empty.
 */
export const parseSimpleSelectableChoices = (stringVal: string): string[] => {
  const parts = stringVal.split("/");
  if (parts.length < 2) return [];
  return parts
    .map((choice) => choice.trim().replace(/^『/, "").replace(/』$/, "").trim())
    .filter((choice) => choice.length > 0);
};

/**
 * SimpleSelectable marks an in-story choice prompt. These stories carry no
 * branching data (the game ignores the answer too), so the effect only
 * surfaces the choice labels to the host UI: playback parks on this
 * checkpoint (is_stop) until the viewer picks one; the controller waits
 * 0.5 s after the pick. Without a choice to make it finishes at once; silent
 * replays (prev) pass through without emitting, and skip mode takes the
 * choice by itself.
 */
export default async function SimpleSelectable(
  controller: Live2DController,
  action: Snippet
): Promise<void> {
  if (controller.replay_silent || controller.animate.fast) return;
  const detail = controller.scenarioData.SpecialEffectData[action.ReferenceIndex];
  const choices = parseSimpleSelectableChoices(detail.StringVal);
  if (choices.length > 0) controller.events.emit("selectable", choices);
}
