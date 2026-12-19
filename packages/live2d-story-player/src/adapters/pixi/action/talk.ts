import type { Howl } from "howler";
import type { Live2DController, PartTalk } from "../Live2DController.js";
import type { Motion, Snippet, TalkData } from "../../../model/scenario-types.js";
import { Live2DAssetType } from "../player-types.js";
import { setSoundGain } from "../audio-volume.js";
import {
  CharacterLayoutDepthType,
  LipSyncMode,
  MotionChangeFactor
} from "../../../model/scenario-types.js";

/** A closed window fades open over this long before its text (the game's 0.2 s, linear). */
const WINDOW_OPEN_MS = 200;

/** The game's text lip-sync mouth values (`LipLevels`), the next one every half letter. */
export const LIP_LEVELS: readonly number[] = [
  0.12, 0.24, 0.9, 1.0, 0.5, 0.24, 0.1, 0.24, 0.45, 0.8, 0.8, 0.96, 0.8, 0.4, 0.24, 0.1, 0.06, 0.1,
  0.24, 0.24, 0.5, 0.7, 0.96, 0.9, 0.8, 0.24, 0.24, 0.1, 0.06, 0.1, 0.24, 0.4, 0.5, 0.9, 0.8, 0.45,
  0.3, 0.24
];
/** Half a letter at the game's text speed (0.06 s): how long each lip level holds. */
export const LIP_LEVEL_MS = 30;

/** The text lip-sync mouth `elapsed_ms` after the first letter; the levels wrap around. */
export const lipLevelAt = (elapsed_ms: number): number =>
  LIP_LEVELS[Math.floor(Math.max(0, elapsed_ms) / LIP_LEVEL_MS) % LIP_LEVELS.length];

/**
 * The mouth of a line without voice (`LipSync` Text): it walks the lip levels from the first
 * letter and shuts on the last one.
 */
export const textMouth = (length: number, now: () => number = () => performance.now()) => {
  let start: number | null = null;
  let done = false;
  return {
    /** The line shows `count` characters now. */
    count: (count: number) => {
      start ??= now();
      if (count >= length) done = true;
    },
    open: () => (start === null || done ? 0 : lipLevelAt(now() - start))
  };
};

/**
 * Starts a talk's motions on cue: each one once the line reaches its `TimingSyncValue`
 * (characters shown, or seconds of voice), in their order. Cues at 0 start at once.
 */
export const motionCues = (motions: readonly Motion[], start: (motion: Motion) => void) => {
  const pending = [...motions];
  const reach = (value: number) => {
    for (let i = 0; i < pending.length;) {
      if (pending[i].TimingSyncValue <= value) start(pending.splice(i, 1)[0]);
      else i += 1;
    }
  };
  reach(0);
  return {
    reach,
    /** Starts every motion still waiting. */
    finish: () => reach(Infinity),
    pending: (): readonly Motion[] => pending
  };
};

export default async function action_talk(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.TalkData[action.ReferenceIndex];
  controller.logger.log("Live2DController", "Talk", action, action_detail);

  // Host-provided text policy; falls back to the original scenario text.
  const resolved = controller.resolveText("talk", action.ReferenceIndex, action_detail.Body);
  const displayText = resolved.displayText;
  const translatedText = resolved.translatedText;
  const costumes = talkingCostumes(controller, action_detail);

  const part: PartTalk = { voiced: false, text_end_at: null, voice_done_at_text_end: true };
  controller.part_talk = part;
  // `WhenFinishCloseWindow`: the window snaps shut when the player goes on past this line.
  controller.close_window_on_advance = action_detail.WhenFinishCloseWindow === 1;

  //clear
  await controller.layers.telop.hide(200);

  const cues = motionCues(action_detail.Motions, (motion) => {
    const costume = controller.live2d_get_costume(motion.Character2dId) ?? "";
    controller.talk_motions.push(
      controller
        .apply_live2d_motion(costume, motion.MotionName, motion.FacialName)
        // Settles once the motion has played out, for Auto's wait.
        .then(() => controller.layers.live2d.find(costume)?.live2DInfo.wait_motion)
        .catch((error: unknown) => {
          controller.logger.warn("Live2DController", "Talk motion failed:", action, error);
          controller.events.emit("warn", `Talk motion failed: ${String(error)}`);
        })
    );
  });
  const by_text = action_detail.MotionChangeFrom !== MotionChangeFactor.PlayTime;

  // The game brings whoever talks to the front (below a character holding the front lock).
  for (const costume of costumes)
    controller.layers.live2d.arrange_depth(costume, CharacterLayoutDepthType.None, true);
  if (action_detail.LipSync === LipSyncMode.Close) controller.layers.live2d.reset_mouth(costumes);

  // A closed window fades open first; an open one shows the new text at once.
  if (!controller.layers.dialog.window_open) {
    await controller.layers.dialog.draw(action_detail.WindowDisplayName, "");
    await controller.layers.dialog.show(WINDOW_OPEN_MS);
  }

  const voice = play_voice(controller, action_detail, costumes);
  part.voiced = voice !== null;
  if (!by_text) {
    // PlayTime: on the voice's clock; without a voice every motion starts at once.
    if (voice) {
      for (const motion of cues.pending())
        schedule_talk_motion(controller, motion.TimingSyncValue * 1000, () =>
          cues.reach(motion.TimingSyncValue)
        );
    } else cues.finish();
  }

  try {
    if (
      controller.replay_silent ||
      !controller.settings.text_animation ||
      controller.animate.fast
    ) {
      await controller.layers.dialog.draw(
        action_detail.WindowDisplayName,
        displayText,
        translatedText
      );
    } else {
      // A line without voice moves the speakers' mouths with the text (`LipSync` Text).
      const mouth =
        action_detail.LipSync === LipSyncMode.Text && action_detail.Voices.length === 0
          ? textMouth(displayText.length)
          : null;
      if (mouth) {
        controller.layers.live2d.stop_speaking();
        controller.layers.live2d.speak_text(costumes, mouth.open);
      }
      try {
        await controller.layers.dialog.animate(
          action_detail.WindowDisplayName,
          displayText,
          translatedText,
          (count) => {
            mouth?.count(count);
            if (by_text) cues.reach(count);
          }
        );
      } finally {
        if (mouth) controller.layers.live2d.stop_text_speaking();
      }
    }
  } finally {
    // The whole line is shown: every text cue has been reached.
    if (by_text) cues.finish();
    part.text_end_at = Date.now();
    part.voice_done_at_text_end = voice === null || !controller.audioAdapter.isPlaying(voice);
  }
}

/**
 * Starts the line's voice, or returns null when there is none to play: a silent replay and skip
 * mode play no voices.
 */
const play_voice = (
  controller: Live2DController,
  talk: TalkData,
  costumes: string[]
): Howl | null => {
  if (talk.Voices.length === 0 || controller.replay_silent || controller.animate.fast) return null;
  controller.layers.live2d.stop_speaking();
  controller.stop_sounds([Live2DAssetType.Talk]);
  const sound = controller.scenarioResource.audio.find(
    (s) => s.identifier === talk.Voices[0].VoiceId && s.type === Live2DAssetType.Talk
  );
  if (!sound) {
    controller.logger.warn("Live2DController", `${talk.Voices[0].VoiceId} not loaded, skip.`);
    controller.events.emit("warn", `${talk.Voices[0].VoiceId} not loaded, skip.`);
    return null;
  }
  setSoundGain(sound.data, talk.Voices[0].Volume);
  const volume = talk.Voices[0].Volume * controller.settings.voice_volume;
  if (costumes.length > 0 && talk.LipSync === LipSyncMode.Voice) {
    controller.layers.live2d.speak(costumes, sound.data, volume);
    controller.logger.log("Live2DController", "Talk/speak", costumes, sound.data);
  } else {
    controller.audioAdapter.setVolume(sound.data, volume);
    controller.audioAdapter.play(sound.data);
  }
  return sound.data;
};

/**
 * Runs `start` after `delay_ms`, or sooner when the player goes on first
 * (`Live2DController.flush_talk_motions`), so a skipped line still leaves its pose.
 */
const schedule_talk_motion = (
  controller: Live2DController,
  delay_ms: number,
  start: () => void
) => {
  const run = () => {
    clearTimeout(timer);
    const index = controller.pending_talk_motions.indexOf(run);
    if (index === -1) return;
    controller.pending_talk_motions.splice(index, 1);
    start();
  };
  const timer = setTimeout(run, delay_ms);
  controller.pending_talk_motions.push(Object.assign(run, { cancel: () => clearTimeout(timer) }));
};

const talkingCostumes = (controller: Live2DController, talk: TalkData): string[] =>
  talk.TalkCharacters.map((c) => controller.live2d_get_costume(c.Character2dId)).filter(
    (i) => i !== undefined
  );
