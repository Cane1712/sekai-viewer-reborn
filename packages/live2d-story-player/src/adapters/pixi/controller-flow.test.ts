import { afterEach, describe, expect, it, vi } from "vitest";

// The game's scenario flow in Live2DController: the window rule, skip mode, Auto's delay, the
// choice and end-of-story waits. Layers and actions are doubles; only the flow is real.
const doubles = vi.hoisted(() => {
  class FakeContainer {
    children: FakeContainer[] = [];
    alpha = 1;
    visible = true;
    pivot = { set: () => undefined };
    position = { set: () => undefined };
    scale = { set: () => undefined };
    addChild<T extends FakeContainer>(...children: T[]): T {
      this.children.push(...children);
      return children[children.length - 1]!;
    }
    removeChildren(): FakeContainer[] {
      return this.children.splice(0);
    }
    destroy(): void {
      this.children = [];
    }
  }

  class FakeLayer {
    root = new FakeContainer();
    set_style = vi.fn();
    capture_initial_state = vi.fn();
    reset = vi.fn();
    destroy = vi.fn();
    hide = vi.fn(async () => {});
    stop_speaking = vi.fn();
    models: { visible: boolean; alpha: number; live2DInfo: { wait_motion: Promise<void> } }[] = [];
    get_model_list = () => this.models;
  }

  class FakeAnimationController {
    abort_controller = new AbortController();
    fast = false;
    instant = false;
    reset_abort = vi.fn();
    abort = vi.fn();
    delay = vi.fn(async (ms: number) => {
      void ms;
    });
    wrapper = vi.fn(async () => {});
    progress_wrapper = vi.fn(async (apply: (progress: number) => void) => apply(1));
  }

  return {
    FakeAnimationController,
    FakeContainer,
    FakeLayer,
    log: { log: vi.fn(), warn: vi.fn() },
    selectable: vi.fn((): string[] => []),
    action: vi.fn(async () => {})
  };
});

vi.mock("pixi.js", () => ({
  Container: doubles.FakeContainer,
  Texture: class {
    static from() {
      return {};
    }
  },
  Ticker: class {}
}));
vi.mock("howler", () => ({ Howl: class {}, Howler: { ctx: null } }));
vi.mock("../../core/log.js", () => ({ log: doubles.log }));
vi.mock("./animation/AnimationController.js", () => ({
  default: doubles.FakeAnimationController
}));
for (const layer of [
  "Background",
  "Fullcolor",
  "Dialog",
  "Telop",
  "PlaceInfo",
  "SceneEffect",
  "Live2D",
  "Wipe",
  "Sekai",
  "FullScreenText",
  "Movie"
])
  vi.doMock(`./layer/${layer}.js`, () => ({ default: doubles.FakeLayer }));
vi.mock("./action/index.js", () => ({ default: doubles.action }));
vi.mock("./action/sound.js", () => ({ fadeOutStoryAmbience: vi.fn() }));
vi.mock("./action/special_effect/SimpleSelectable.js", () => ({
  parseSimpleSelectableChoices: doubles.selectable
}));

import type { Application } from "pixi.js";
import { Live2DAssetType } from "./player-types.js";
import {
  CharacterLayoutMode,
  SnippetAction,
  SnippetProgressBehavior,
  SpecialEffectType
} from "../../model/scenario-types.js";
import type { IScenarioData, Snippet } from "../../model/scenario-types.js";
import type { PixiStoryAudioAdapter } from "./audio-adapter.js";

const { Live2DController } = await import("./Live2DController.js");

const snippet = (
  Action: SnippetAction,
  ProgressBehavior = SnippetProgressBehavior.WaitUnitilFinished,
  Delay = 0
): Snippet => ({ Action, ProgressBehavior, ReferenceIndex: 0, Delay });

const scenario = (Snippets: Snippet[]): IScenarioData => ({
  ScenarioId: "flow-test",
  AppearCharacters: [],
  FirstLayout: [],
  FirstBgm: "",
  FirstBackground: "",
  FirstCharacterLayoutMode: CharacterLayoutMode.Normal,
  Snippets,
  TalkData: [{ Motions: [] } as unknown as IScenarioData["TalkData"][number]],
  LayoutData: [],
  SpecialEffectData: [
    {
      EffectType: SpecialEffectType.SimpleSelectable,
      StringVal: "",
      StringValSub: "",
      Duration: 0,
      IntVal: 0
    }
  ],
  SoundData: [],
  NeedBundleNames: [],
  IncludeSoundDataBundleNames: [],
  ScenarioSnippetCharacterLayoutModes: []
});

const createController = (Snippets: Snippet[], voicePlaying = false) => {
  const audioAdapter = {
    isPlaying: vi.fn(() => voicePlaying),
    stop: vi.fn(),
    once: vi.fn()
  } as unknown as PixiStoryAudioAdapter;
  const controller = new Live2DController(
    { stage: new doubles.FakeContainer() } as unknown as Application,
    [1280, 720],
    {
      scenarioData: scenario(Snippets),
      scenarioResource: {
        image: [],
        video: [],
        audio: [{ identifier: "v", type: Live2DAssetType.Talk, url: "", data: {} }]
      } as never,
      modelData: [],
      audioAdapter
    }
  );
  controller.live2d_load_model = vi.fn(async () => {});
  const animate = controller.animate as unknown as InstanceType<
    typeof doubles.FakeAnimationController
  >;
  return { controller, animate, audioAdapter };
};

afterEach(() => {
  vi.useRealTimers();
  doubles.selectable.mockReturnValue([]);
});

describe("Live2DController game flow", () => {
  it("snaps a WhenFinishCloseWindow window shut when the player goes on, and only then", async () => {
    const { controller } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.Talk),
      snippet(SnippetAction.Talk, SnippetProgressBehavior.WaitUnitilFinished, 2),
      snippet(SnippetAction.None)
    ]);
    const dialog = controller.layers.dialog;
    let alphaDuringActions = -1;
    controller.apply_action = vi.fn(async () => {
      alphaDuringActions = dialog.root.alpha;
    });

    // A long delay before the next line no longer hides the window.
    await controller.step_until_checkpoint(0);
    expect(alphaDuringActions).toBe(1);
    expect(dialog.hide).not.toHaveBeenCalled();

    controller.close_window_on_advance = true;
    await controller.step_until_checkpoint(1);
    expect(alphaDuringActions).toBe(0);
    expect(controller.close_window_on_advance).toBe(false);
  });

  it("skips snippet delays in skip mode and stops the voice when it turns on", async () => {
    const { controller, animate } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.Talk, SnippetProgressBehavior.WaitUnitilFinished, 1)
    ]);
    const stop = vi.spyOn(controller, "stop_sounds");

    await controller.apply_action(1);
    expect(animate.delay).toHaveBeenCalledWith(1000);
    animate.delay.mockClear();

    controller.set_fast_forward(true);
    expect(animate.fast).toBe(true);
    expect(stop).toHaveBeenCalledWith([Live2DAssetType.Talk]);
    await controller.apply_action(1);
    expect(animate.delay).not.toHaveBeenCalled();
  });

  it("does not wait for voices in skip mode", async () => {
    const { controller, animate, audioAdapter } = createController([], true);
    animate.fast = true;
    await controller.wait_talk_sounds_finished();
    expect(audioAdapter.once).not.toHaveBeenCalled();
  });

  it("waits 0.25 s after the last part, but not in a silent replay", async () => {
    const { controller, animate } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.None)
    ]);
    controller.apply_action = vi.fn(async () => {});

    await expect(controller.step_until_checkpoint(0)).resolves.toBe(-1);
    expect(animate.delay).toHaveBeenCalledWith(250);
    animate.delay.mockClear();
    await controller.step_until_checkpoint(0, { silent: true });
    expect(animate.delay).not.toHaveBeenCalled();
  });

  it("waits 0.5 s after a choice is taken", async () => {
    const { controller, animate } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.SpecialEffect),
      snippet(SnippetAction.Talk),
      snippet(SnippetAction.None)
    ]);
    controller.apply_action = vi.fn(async () => {});
    doubles.selectable.mockReturnValue(["a", "b"]);

    await controller.step_until_checkpoint(1);
    expect(animate.delay).toHaveBeenCalledWith(500);
  });

  it("stops a silent walk at `stop_at` and plays on from there", async () => {
    const { controller } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.None),
      snippet(SnippetAction.None, SnippetProgressBehavior.Now),
      snippet(SnippetAction.Talk),
      snippet(SnippetAction.None)
    ]);
    const applied: number[] = [];
    controller.apply_action = vi.fn(async (step: number) => {
      applied.push(step);
    });

    await expect(controller.step_until_checkpoint(0, { silent: true, stop_at: 1 })).resolves.toBe(
      1
    );
    await expect(controller.step_until_checkpoint(1)).resolves.toBe(3);
    expect(applied).toEqual([0, 1, 2, 3]);
  });

  it("adds 1.0 s in Auto after a full-screen text page and fades its last page out on advance", async () => {
    const { controller } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.SpecialEffect),
      snippet(SnippetAction.Talk)
    ]);
    controller.scenarioData.SpecialEffectData[0]!.EffectType = SpecialEffectType.FullScreenText;
    const text = controller.layers.fullscreen_text as unknown as {
      close_pending: boolean;
      hide: ReturnType<typeof vi.fn>;
    };

    await controller.step_until_checkpoint(0);
    expect(controller.part_fullscreen_text).toBe(true);
    await expect(controller.auto_advance_delay_ms()).resolves.toBe(1000);
    expect(text.hide).not.toHaveBeenCalled();

    text.close_pending = true;
    await controller.step_until_checkpoint(1);
    expect(text.hide).toHaveBeenCalledWith(1000);
    expect(controller.part_fullscreen_text).toBe(false);
  });

  it("stops at a choice only when it asks for one (two or more '/' parts)", async () => {
    const steps = [
      snippet(SnippetAction.None),
      snippet(SnippetAction.SpecialEffect),
      snippet(SnippetAction.Talk),
      snippet(SnippetAction.None)
    ];
    const asks = createController(steps).controller;
    asks.scenarioData.SpecialEffectData[0]!.StringVal = "『はい』/『いいえ』";
    await expect(asks.step_until_checkpoint(0)).resolves.toBe(1);

    const single = createController(steps).controller;
    single.scenarioData.SpecialEffectData[0]!.StringVal = "『はい』";
    await expect(single.step_until_checkpoint(0)).resolves.toBe(2);
  });

  it("drops voice-timed talk motions on a rewind without starting them", () => {
    const { controller } = createController([snippet(SnippetAction.None)]);
    const start = vi.fn();
    const cancel = vi.fn();
    controller.pending_talk_motions.push(Object.assign(start, { cancel }));

    controller.reset_for_replay();
    expect(cancel).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
    expect(controller.pending_talk_motions).toEqual([]);
  });

  it("starts the last line's late motions when the player goes on", async () => {
    const { controller } = createController([
      snippet(SnippetAction.None),
      snippet(SnippetAction.Talk),
      snippet(SnippetAction.None)
    ]);
    controller.apply_action = vi.fn(async () => {});
    const start = vi.fn(() => controller.pending_talk_motions.splice(0));
    controller.pending_talk_motions.push(start);

    await controller.step_until_checkpoint(0);
    expect(start).toHaveBeenCalledOnce();
  });

  describe("Auto delay", () => {
    it("waits 2.0 s from the end of a line without voice", async () => {
      vi.useFakeTimers({ now: 10_000 });
      const { controller } = createController([]);
      controller.part_talk = { voiced: false, text_end_at: 10_000, voice_done_at_text_end: true };
      await expect(controller.auto_advance_delay_ms()).resolves.toBe(2000);
      vi.setSystemTime(10_500);
      await expect(controller.auto_advance_delay_ms()).resolves.toBe(1500);
    });

    it("waits 2.0 s when the voice had ended before the text", async () => {
      vi.useFakeTimers({ now: 10_000 });
      const { controller } = createController([]);
      controller.part_talk = { voiced: true, text_end_at: 10_000, voice_done_at_text_end: true };
      await expect(controller.auto_advance_delay_ms()).resolves.toBe(2000);
    });

    it("waits for the stage's motions after a voiced line, then 0.5 s", async () => {
      const { controller } = createController([]);
      let finish!: () => void;
      const motion = new Promise<void>((resolve) => (finish = resolve));
      (controller.layers.live2d as unknown as InstanceType<typeof doubles.FakeLayer>).models = [
        { visible: true, alpha: 1, live2DInfo: { wait_motion: motion } },
        { visible: false, alpha: 1, live2DInfo: { wait_motion: new Promise<void>(() => {}) } }
      ];
      controller.part_talk = {
        voiced: true,
        text_end_at: Date.now(),
        voice_done_at_text_end: false
      };
      let delay: number | null = null;
      void controller.auto_advance_delay_ms().then((ms) => (delay = ms));
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(delay).toBeNull();
      finish();
      await vi.waitFor(() => expect(delay).toBe(500));
    });

    it("keeps the earlier delay after a checkpoint that is no talk", async () => {
      const { controller } = createController([]);
      controller.part_talk = null;
      await expect(controller.auto_advance_delay_ms()).resolves.toBe(1500);
    });
  });
});
