// Browser-only story stage: plays a chapter with Live2D (`@platform/live2d-story-player`) in a
// canvas, and keeps the reader's line in step with it. The reader imports this module on demand,
// so Text mode never downloads Pixi, Howler or the Cubism runtime. Modeled on apps/media-lab-site
// (src/lib/story/story-player-session.ts and StoryPlayerHost.svelte).

import { asset } from "$app/paths";
import type { AssetPath } from "$app/types";
import {
  createStoryPlayer,
  Live2DAssetType,
  Live2DLoadProgressType,
  SnippetAction,
  SpecialEffectType,
  type ILive2DAssetUrl,
  type IScenarioData,
  type StoryPlayerState
} from "@platform/live2d-story-player";
import type { Live2DController, PixiStoryRuntimeOptions } from "@platform/live2d-story-player/pixi";
import type { Howl } from "howler";
import type { Region } from "@platform/sekai-domain";
import { assets } from "#lib/data/assets.js";
import { prefetchStageModels, stageModelSource } from "./stage-models.js";
import {
  lineAtStep,
  nextCheckpoint,
  playbackScenario,
  previousStep,
  stageMap,
  stageMedia,
  stageUi,
  stepBeforeLine,
  type StageAsset
} from "./stage-script.js";

export type StageStatus = "loading" | "ready" | "playing" | "finished" | "error";

export type StageEvents = {
  status(status: StageStatus): void;
  /** Share of the files loaded, 0 to 1. */
  progress(ratio: number): void;
  /** The reader line the stage shows now. */
  line(index: number): void;
  /** Replies of an in-story choice while playback waits on one; null once it goes on. */
  choices(choices: readonly string[] | null): void;
};

export type StageOptions = {
  readonly host: HTMLElement;
  readonly scenario: unknown;
  readonly region: Region;
  readonly isCardStory: boolean;
  /** How many lines the reader shows; the stage never reports a line past them. */
  readonly lineCount: number;
  readonly auto: boolean;
  readonly voice: boolean;
  readonly textAnimation: boolean;
  readonly events: StageEvents;
};

export type Stage = {
  /** Loads the stage and plays from reader line `line` (null: the beginning). */
  start(line: number | null): Promise<void>;
  /** Skips the running animation, or plays the next line. */
  next(): void;
  previous(): void;
  /** Plays from reader line `line`. */
  seek(line: number): void;
  /**
   * Skips to the end, as the game's Skip does: the chapter ends at once, unless a movie lies
   * ahead; then it plays on from just before the movie.
   */
  skipToEnd(): void;
  setAuto(on: boolean): void;
  /** The game's skip mode (fast-forward): the stage plays on by itself, fast and without voices. */
  setFast(on: boolean): void;
  setVoice(on: boolean): void;
  setTextAnimation(on: boolean): void;
  /** Shows or hides the text box and captions, so only the stage shows. */
  setUiVisible(on: boolean): void;
  resize(): void;
  destroy(): void;
};

/** Whether this browser can draw the stage at all. */
export const hasWebgl = (): boolean => {
  try {
    const canvas = document.createElement("canvas");
    return (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) !== null;
  } catch {
    return false;
  }
};

const VOICE_VOLUME = 0.8;
const BGM_VOLUME = 0.5;
const SE_VOLUME = 0.8;
/** How long Auto waits on an in-story choice before going on. */
const AUTO_CHOICE_MS = 1500;

/** The first movie effect after `step`, or -1. */
const movieAfter = (data: IScenarioData, step: number): number =>
  data.Snippets.findIndex(
    (snippet, index) =>
      index > step &&
      snippet.Action === SnippetAction.SpecialEffect &&
      data.SpecialEffectData[snippet.ReferenceIndex]?.EffectType === SpecialEffectType.Movie
  );

let cubismCore: Promise<void> | null = null;

/** Loads the Cubism Core script once; the Live2D plugin needs it before it is imported. */
const ensureCubismCore = (): Promise<void> => {
  if ((window as { Live2DCubismCore?: unknown }).Live2DCubismCore !== undefined) {
    return Promise.resolve();
  }
  cubismCore ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = asset("live2d/cubism-core/live2dcubismcore.min.js" as AssetPath);
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      cubismCore = null;
      reject(new Error("Live2D Cubism Core could not load"));
    };
    document.head.append(script);
  });
  return cubismCore;
};

type AudioAdapter = NonNullable<
  NonNullable<NonNullable<PixiStoryRuntimeOptions["loadOptions"]>["media"]>["audio"]
>;

/**
 * Sounds that fail to load stay silent instead of stopping the whole stage: a missing voice or
 * sound effect should not cost the visitor the chapter.
 */
const forgivingAudio = (HowlClass: typeof Howl): AudioAdapter => ({
  create: (url) => new HowlClass({ src: [url], preload: false, loop: false, html5: false }),
  load: (sound, _url, signal) =>
    new Promise<void>((resolve, reject) => {
      const finish = (): void => {
        sound.off("load", finish);
        sound.off("loaderror", finish);
        signal.removeEventListener("abort", abort);
        resolve();
      };
      const abort = (): void => {
        sound.off("load", finish);
        sound.off("loaderror", finish);
        reject(signal.reason instanceof Error ? signal.reason : new Error("Aborted"));
      };
      if (signal.aborted) {
        abort();
        return;
      }
      sound.once("load", finish);
      sound.once("loaderror", finish);
      signal.addEventListener("abort", abort, { once: true });
      sound.load();
    }),
  release: (sound) => {
    sound.stop();
    sound.unload();
  }
});

type ImageAdapter = NonNullable<
  NonNullable<NonNullable<PixiStoryRuntimeOptions["loadOptions"]>["media"]>["image"]
>;

/** A transparent pixel: what a missing picture shows. */
const BLANK_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Pictures that fail to load (a background missing from the asset host) stay blank instead of
 * stopping the whole stage, as sounds do.
 */
const forgivingImage: ImageAdapter = {
  create: () => new Image(),
  load: (image, url, signal) =>
    new Promise<void>((resolve, reject) => {
      const clear = (): void => {
        image.onload = null;
        image.onerror = null;
        signal.removeEventListener("abort", abort);
      };
      const abort = (): void => {
        clear();
        reject(signal.reason instanceof Error ? signal.reason : new Error("Aborted"));
      };
      if (signal.aborted) {
        abort();
        return;
      }
      image.onload = () => {
        clear();
        resolve();
      };
      image.onerror = () => {
        image.onerror = null;
        image.src = BLANK_IMAGE;
      };
      signal.addEventListener("abort", abort, { once: true });
      image.crossOrigin = "anonymous";
      image.src = url;
    }),
  release: (image) => {
    image.onload = null;
    image.onerror = null;
    image.src = "";
  }
};

const loadPhases = [
  Live2DLoadProgressType.Media,
  Live2DLoadProgressType.ModelData,
  Live2DLoadProgressType.ModelAssets,
  Live2DLoadProgressType.ModelMotion
] as const;

export const createStage = (options: StageOptions): Stage => {
  const { host, events } = options;
  const data = playbackScenario(options.scenario);
  const map = data ? stageMap(data) : { lines: [], steps: [0] };
  const lastLine = Math.min(map.lines.length, options.lineCount) - 1;

  const url = (item: StageAsset): string =>
    item.local
      ? asset(item.path as AssetPath)
      : new URL(assets.url(options.region, item.path), location.href).href;
  const toAssetUrl = (item: StageAsset): ILive2DAssetUrl =>
    ({ identifier: item.identifier, type: item.type, url: url(item) }) as ILive2DAssetUrl;

  let controller: Live2DController | null = null;
  let destroyed = false;
  let seeking = false;
  let auto = options.auto;
  let fast = false;
  /** The step the line on stage was played from. */
  let from = 0;
  let choiceTimer: ReturnType<typeof setTimeout> | null = null;
  const done = new Map<string, number>();
  /** The silent replay step in flight while seeking: the stage is torn down after it. */
  let replaying: Promise<unknown> | null = null;

  const stageSize = (): [number, number] => {
    const width = Math.max(1, host.clientWidth || 960);
    return [width, Math.max(1, host.clientHeight || Math.round((width * 9) / 16))];
  };

  const clearChoice = (): void => {
    if (choiceTimer !== null) clearTimeout(choiceTimer);
    choiceTimer = null;
    events.choices(null);
  };

  const player = createStoryPlayer({
    autoplay: auto,
    initialize: async (signal) => {
      if (data === null) throw new Error("Not a scenario");
      prefetchStageModels(data.AppearCharacters.map((character) => character.CostumeType));
      const [, { Howl: HowlClass }] = await Promise.all([ensureCubismCore(), import("howler")]);
      if (signal.aborted) throw new Error("Aborted");
      const pixi = await import("@platform/live2d-story-player/pixi");
      if (signal.aborted) throw new Error("Aborted");
      return pixi.createPixiStoryRuntime(
        {
          host,
          stageSize: stageSize(),
          scenarioData: data,
          mediaAssets: stageMedia(data, options.isCardStory).map(toAssetUrl),
          uiAssets: stageUi(data).map(toAssetUrl),
          modelSource: stageModelSource,
          settings: {
            voiceVolume: options.voice ? VOICE_VOLUME : 0,
            bgmVolume: BGM_VOLUME,
            seVolume: SE_VOLUME,
            textAnimation: options.textAnimation
          },
          loadOptions: { media: { audio: forgivingAudio(HowlClass), image: forgivingImage } },
          // The stage keeps the controller to replay to any line (see `seekStep`).
          createController: (application, size, loaded) => {
            controller = new pixi.Live2DController(
              application as unknown as ConstructorParameters<typeof pixi.Live2DController>[0],
              size,
              loaded
            );
            return controller;
          },
          callbacks: {
            onProgress: (type, count, total) => {
              if (signal.aborted || total <= 0) return;
              done.set(type, Math.min(1, count / total));
              const sum = loadPhases.reduce((all, phase) => all + (done.get(phase) ?? 0), 0);
              events.progress(sum / loadPhases.length);
            },
            onSelectable: (choices) => {
              if (signal.aborted || seeking || fast) return;
              events.choices(choices);
              if (auto) choiceTimer ??= setTimeout(() => next(), AUTO_CHOICE_MS);
            }
          }
        },
        signal
      );
    }
  });

  const unsubscribe = player.subscribe(({ state }: { state: StoryPlayerState }) => {
    if (destroyed || state === "destroyed") return;
    if (state === "playing") {
      if (seeking || controller === null || data === null) return;
      // The line appears as its part starts playing.
      from = controller.step;
      const line = lineAtStep(map, nextCheckpoint(data, from));
      if (line >= 0) events.line(Math.min(line, lastLine));
    }
    if (seeking) return;
    events.status(state === "idle" ? "loading" : state);
  });

  /** Waits until no part is playing, skipping the one that is. */
  const settle = (): Promise<void> =>
    new Promise((resolve) => {
      if (player.state !== "playing") {
        resolve();
        return;
      }
      player.abort();
      let finished = false;
      let off: (() => void) | null = null;
      off = player.subscribe(({ state }) => {
        if (finished || state === "playing") return;
        finished = true;
        off?.();
        resolve();
      });
      if (finished) off();
    });

  /**
   * Replays the story without sound up to `target` (a step playback stops at), then plays the next
   * part as usual. Going back starts again from a blank stage, as the player's own rewind does.
   */
  const seekStep = async (target: number): Promise<void> => {
    if (seeking || destroyed || controller === null) return;
    seeking = true;
    clearChoice();
    player.setAutoplay(false);
    player.setFastForward(false);
    try {
      await settle();
      if (player.state === "finished") await player.restart();
      const active = controller;
      if (destroyed || player.state !== "ready") return;
      active.stop_sounds([Live2DAssetType.Talk, Live2DAssetType.SoundEffect]);
      active.animate.abort();
      let index = active.step;
      if (target < index) {
        active.reset_for_replay();
        index = 0;
      }
      while (index !== target && index !== -1) {
        const pending = active.step_until_checkpoint(index, { silent: true, stop_at: target });
        replaying = pending;
        index = await pending;
        replaying = null;
        if (destroyed) return;
      }
      active.step = target;
    } finally {
      seeking = false;
      if (!destroyed) {
        player.setAutoplay(auto);
        player.setFastForward(fast);
      }
    }
    if (!destroyed) void player.nextStep();
  };

  /**
   * The game's Skip: the rest of the chapter replays silently and it ends, unless a movie lies
   * ahead; then playback goes on from the snippet before it. (In the game a name input ahead
   * would come first; this player has no name input, so it is not looked for.)
   */
  const skipToEnd = async (): Promise<void> => {
    if (seeking || destroyed || controller === null || data === null) return;
    seeking = true;
    clearChoice();
    player.setAutoplay(false);
    player.setFastForward(false);
    let movie = -1;
    try {
      // The part playing now ends first, so a movie inside it does not count as ahead.
      await settle();
      if (!destroyed && controller !== null) movie = movieAfter(data, controller.step);
      if (movie === -1 && !destroyed && player.state === "ready") await player.skipToEnd();
    } finally {
      seeking = false;
      if (!destroyed) {
        player.setAutoplay(auto);
        player.setFastForward(fast);
      }
    }
    if (movie !== -1) {
      await seekStep(movie - 1);
      return;
    }
    if (destroyed || controller === null || player.state !== "finished") return;
    from = controller.step;
    events.line(lastLine);
    events.status("finished");
  };

  const next = (): void => {
    if (seeking || destroyed) return;
    clearChoice();
    if (player.state === "playing") player.abort();
    else if (player.state === "ready") void player.nextStep();
  };

  return {
    start: async (line) => {
      try {
        await player.load();
      } catch {
        return;
      }
      if (destroyed || player.state !== "ready") return;
      if (line !== null && line > 0) await seekStep(stepBeforeLine(map, line));
      else void player.nextStep();
    },
    next,
    previous: () => void seekStep(previousStep(map, from)),
    seek: (line) => void seekStep(stepBeforeLine(map, line)),
    skipToEnd: () => void skipToEnd(),
    setFast: (on) => {
      if (fast === on) return;
      fast = on;
      // Skip mode takes a waiting choice by itself.
      if (on) clearChoice();
      if (!seeking) player.setFastForward(on);
    },
    setAuto: (on) => {
      auto = on;
      if (!seeking) player.setAutoplay(on);
      if (on && player.state === "ready" && controller?.pending_selectable)
        choiceTimer ??= setTimeout(() => next(), AUTO_CHOICE_MS);
    },
    setVoice: (on) => player.setVolume({ voiceVolume: on ? VOICE_VOLUME : 0 }),
    setTextAnimation: (on) => player.setTextAnimation(on),
    setUiVisible: (on) => player.setUiVisible(on),
    resize: () => {
      const [width, height] = stageSize();
      player.resize(width, height);
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      if (choiceTimer !== null) clearTimeout(choiceTimer);
      unsubscribe();
      controller = null;
      if (replaying) void replaying.catch(() => {}).finally(() => player.destroy());
      else player.destroy();
    }
  };
};
