import { afterEach, describe, expect, it, vi } from "vitest";

import type { Live2DController } from "../Live2DController.js";
import { Live2DAssetType } from "../player-types.js";
import {
  LipSyncMode,
  MotionChangeFactor,
  SnippetAction,
  SnippetProgressBehavior
} from "../../../model/scenario-types.js";
import type { Motion, Snippet, TalkData } from "../../../model/scenario-types.js";
import action_talk, { LIP_LEVELS, lipLevelAt, motionCues, textMouth } from "./talk.js";

const snippet: Snippet = {
  Action: SnippetAction.Talk,
  ProgressBehavior: SnippetProgressBehavior.WaitUnitilFinished,
  ReferenceIndex: 0,
  Delay: 0
};

const motion = (MotionName: string, TimingSyncValue: number): Motion => ({
  Character2dId: 1,
  MotionName,
  FacialName: "",
  TimingSyncValue
});

const talkData = (overrides: Partial<TalkData> = {}): TalkData => ({
  TalkCharacters: [{ Character2dId: 1 }],
  WindowDisplayName: "Miku",
  Body: "abcd",
  TalkTention: 0,
  LipSync: LipSyncMode.Voice,
  MotionChangeFrom: MotionChangeFactor.Text,
  Motions: [],
  Voices: [],
  Speed: 0,
  FontSize: 0,
  WhenFinishCloseWindow: 0,
  RequirePlayEffect: 0,
  EffectReferenceIdx: 0,
  RequirePlaySound: 0,
  SoundReferenceIdx: 0,
  ...overrides
});

const createController = (
  talk: TalkData,
  options: {
    windowOpen?: boolean;
    fast?: boolean;
    voicePlaying?: boolean;
    typing?: Promise<void>;
  } = {}
) => {
  const order: string[] = [];
  const voice = { name: "voice" };
  let counts: ((count: number) => void) | undefined;
  const layers = {
    telop: { hide: vi.fn(async () => {}) },
    dialog: {
      window_open: options.windowOpen ?? true,
      draw: vi.fn(async (_name: string, text: string) => {
        order.push(`draw:${text}`);
      }),
      show: vi.fn(async () => {
        order.push("show");
      }),
      animate: vi.fn(
        async (
          _name: string,
          text: string,
          _translated?: string | null,
          onCount?: (count: number) => void
        ) => {
          order.push(`animate:${text}`);
          counts = onCount;
          await options.typing;
        }
      )
    },
    live2d: {
      speak: vi.fn(() => order.push("voice")),
      stop_speaking: vi.fn(),
      speak_text: vi.fn(),
      stop_text_speaking: vi.fn(),
      reset_mouth: vi.fn(),
      arrange_depth: vi.fn()
    }
  };
  const controller = {
    scenarioData: { TalkData: [talk] },
    scenarioResource: {
      audio: [{ identifier: "v1", type: Live2DAssetType.Talk, data: voice }]
    },
    layers,
    logger: { log: vi.fn(), warn: vi.fn() },
    events: { emit: vi.fn() },
    replay_silent: false,
    animate: { fast: options.fast ?? false },
    part_talk: null,
    close_window_on_advance: false,
    talk_motions: [],
    pending_talk_motions: [],
    settings: { text_animation: true, voice_volume: 0.8 },
    audioAdapter: {
      setVolume: vi.fn(),
      play: vi.fn(),
      isPlaying: vi.fn(() => options.voicePlaying ?? true)
    },
    resolveText: vi.fn((_kind: string, _index: number, original: string) => ({
      displayText: original,
      translatedText: null
    })),
    live2d_get_costume: vi.fn(() => "costume-a"),
    apply_live2d_motion: vi.fn(async (_costume: string, name: string) => {
      order.push(`motion:${name}`);
    }),
    stop_sounds: vi.fn()
  };
  return {
    controller: controller as unknown as Live2DController,
    fake: controller,
    layers,
    order,
    count: (value: number) => counts?.(value)
  };
};

afterEach(() => {
  vi.useRealTimers();
});

describe("text lip sync", () => {
  it("walks the game's 38 lip levels, one every half letter (30 ms), and wraps", () => {
    expect(LIP_LEVELS).toHaveLength(38);
    expect([0, 29, 30, 60, 90].map(lipLevelAt)).toEqual([0.12, 0.12, 0.24, 0.9, 1.0]);
    expect(lipLevelAt(37 * 30)).toBe(0.24);
    expect(lipLevelAt(38 * 30)).toBe(0.12);
  });

  it("opens from the first letter and shuts on the last one", () => {
    let now = 1000;
    const mouth = textMouth(3, () => now);
    expect(mouth.open()).toBe(0);
    mouth.count(1);
    expect(mouth.open()).toBe(0.12);
    now += 60;
    mouth.count(2);
    expect(mouth.open()).toBe(0.9);
    now += 60;
    mouth.count(3);
    expect(mouth.open()).toBe(0);
  });
});

describe("talk motion cues", () => {
  it("starts each motion once its timing value is reached, 0 at once", () => {
    const started: string[] = [];
    const cues = motionCues([motion("a", 0), motion("c", 3), motion("b", 2)], (m) =>
      started.push(m.MotionName)
    );
    expect(started).toEqual(["a"]);
    cues.reach(2);
    expect(started).toEqual(["a", "b"]);
    cues.reach(2);
    cues.finish();
    expect(started).toEqual(["a", "b", "c"]);
  });

  it("starts Text motions as the line types out", async () => {
    let release!: () => void;
    const typing = new Promise<void>((resolve) => (release = resolve));
    const { controller, order, count } = createController(
      talkData({ Motions: [motion("now", 0), motion("third", 3)] }),
      { typing }
    );
    const done = action_talk(controller, snippet);
    await vi.waitFor(() => expect(order).toContain("animate:abcd"));
    expect(order).toEqual(["motion:now", "animate:abcd"]);
    count(2);
    expect(order).toEqual(["motion:now", "animate:abcd"]);
    count(3);
    expect(order).toEqual(["motion:now", "animate:abcd", "motion:third"]);
    release();
    await done;
  });

  it("starts PlayTime motions on the voice's clock, or at once without a voice", async () => {
    vi.useFakeTimers();
    const voiced = createController(
      talkData({
        MotionChangeFrom: MotionChangeFactor.PlayTime,
        Voices: [{ Character2dId: 1, VoiceId: "v1", Volume: 1 }],
        Motions: [motion("late", 1.5)]
      })
    );
    await action_talk(voiced.controller, snippet);
    expect(voiced.order).not.toContain("motion:late");
    expect(voiced.fake.pending_talk_motions).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1500);
    expect(voiced.order).toContain("motion:late");
    expect(voiced.fake.pending_talk_motions).toHaveLength(0);

    const silent = createController(
      talkData({ MotionChangeFrom: MotionChangeFactor.PlayTime, Motions: [motion("late", 1.5)] })
    );
    await action_talk(silent.controller, snippet);
    expect(silent.order).toContain("motion:late");
  });
});

describe("talk window and skip mode", () => {
  it("fades a closed window open before the text starts", async () => {
    const { controller, order } = createController(talkData(), { windowOpen: false });
    await action_talk(controller, snippet);
    expect(order).toEqual(["draw:", "show", "animate:abcd"]);
  });

  it("starts the text at once in an open window", async () => {
    const { controller, layers, order } = createController(talkData());
    await action_talk(controller, snippet);
    expect(layers.dialog.show).not.toHaveBeenCalled();
    expect(order).toEqual(["animate:abcd"]);
  });

  it("asks for the window to shut on advance after a WhenFinishCloseWindow line", async () => {
    const { controller, fake } = createController(talkData({ WhenFinishCloseWindow: 1 }));
    await action_talk(controller, snippet);
    expect(fake.close_window_on_advance).toBe(true);
  });

  it("shows the text at once and plays no voice in skip mode", async () => {
    const { controller, fake, layers } = createController(
      talkData({ Voices: [{ Character2dId: 1, VoiceId: "v1", Volume: 1 }] }),
      { fast: true }
    );
    await action_talk(controller, snippet);
    expect(layers.dialog.animate).not.toHaveBeenCalled();
    expect(layers.dialog.draw).toHaveBeenCalledWith("Miku", "abcd", null);
    expect(layers.live2d.speak).not.toHaveBeenCalled();
    expect(fake.part_talk).toMatchObject({ voiced: false, voice_done_at_text_end: true });
  });

  it("records whether the voice outlived the text, for Auto", async () => {
    const voiced = talkData({ Voices: [{ Character2dId: 1, VoiceId: "v1", Volume: 1 }] });
    const playing = createController(voiced, { voicePlaying: true });
    await action_talk(playing.controller, snippet);
    expect(playing.fake.part_talk).toMatchObject({ voiced: true, voice_done_at_text_end: false });

    const ended = createController(voiced, { voicePlaying: false });
    await action_talk(ended.controller, snippet);
    expect(ended.fake.part_talk).toMatchObject({ voiced: true, voice_done_at_text_end: true });
  });
});
