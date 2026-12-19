import { Container, Ticker, AlphaFilter, ColorMatrixFilter } from "pixi.js";
import type { ColorMatrix } from "pixi.js";
import BaseLayer from "./BaseLayer.js";

import type {
  ILive2DLayerData,
  ILive2DModelDataCollection,
  Ilive2DModelInfo
} from "../player-types.js";
import { createHowlerStoryAudioAdapter } from "../audio-adapter.js";
import type { PixiStoryAudioAdapter, PixiStoryLipSyncConnection } from "../audio-adapter.js";
import { CharacterLayoutDepthType } from "../../../model/scenario-types.js";

import {
  Live2DLoader,
  Live2DModel,
  MotionPriority,
  MotionPreloadStrategy,
  Cubism4InternalModel
} from "@sekai-world/pixi-live2d-display-mulmotion/cubism4";
import type { Live2DModelOptions } from "@sekai-world/pixi-live2d-display-mulmotion/cubism4";
import { readKeptModelFile } from "../kept-model-files.js";

// Models read the files the preload kept in memory before asking the network (once per page).
if (!Live2DLoader.middlewares.includes(readKeptModelFile as never)) {
  Live2DLoader.middlewares.unshift(readKeptModelFile as never);
}

import type { Howl } from "howler";

// effects
import Hologram from "../animation/Hologram.js";

/** Root mean square of an audio frame: the voice level the mouth follows. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}

/**
 * The game's mouth opening for a voice level x (its RMS): x·(1+x)^1.75, shut below 0.06, at least
 * 0.2 once open, at most 1.
 */
export function voice_mouth_target(level: number): number {
  const target = level * (1 + level) ** 1.75;
  if (target < 0.06) return 0;
  if (target < 0.2) return 0.2;
  return Math.min(target, 1);
}

/**
 * The game's per-frame step of the mouth from `current` toward `target`: quick while the mouth is
 * nearly shut, slow for small changes, otherwise a quarter of the way.
 */
export function smooth_mouth(target: number, current: number): number {
  if (current < 0.1) return 0.6 * target + 0.4 * current;
  if (Math.abs(target - current) < 0.1) return 0.2 * target + 0.8 * current;
  return 0.25 * target + 0.75 * current;
}

export interface ShakeKey {
  /** Progress (0–1) at which the shake reaches `offset`. */
  t: number;
  offset: number;
}

/**
 * Key points of a DOTween-style ShakePosition along one axis: `vibrato` shakes per second, each
 * turning back about 180° ± `randomness`, the strength fading out step by step (with later steps
 * lasting longer), ending at offset 0.
 */
export function shake_keys(
  duration_ms: number,
  strength: number,
  random: () => number = Math.random,
  vibrato = 10,
  randomness = 90
): ShakeKey[] {
  const count = Math.max(2, Math.floor((vibrato * duration_ms) / 1000));
  const weights = Array.from({ length: count }, (_, i) => (i + 1) / count);
  const total = weights.reduce((a, b) => a + b, 0);
  const keys: ShakeKey[] = [];
  let angle = random() * 360;
  let magnitude = strength;
  let t = 0;
  for (let i = 0; i < count - 1; i++) {
    t += weights[i] / total;
    if (i > 0) angle = angle - 180 + (random() * 2 - 1) * randomness;
    keys.push({ t, offset: magnitude * Math.cos((angle * Math.PI) / 180) });
    magnitude -= strength / count;
  }
  keys.push({ t: 1, offset: 0 });
  return keys;
}

/** The shake offset at `progress` (0–1), moving linearly between key points. */
export function shake_offset(keys: ShakeKey[], progress: number): number {
  let previous: ShakeKey = { t: 0, offset: 0 };
  for (const key of keys) {
    if (progress <= key.t) {
      const span = key.t - previous.t;
      if (span <= 0) return key.offset;
      return previous.offset + ((key.offset - previous.offset) * (progress - previous.t)) / span;
    }
    previous = key;
  }
  return 0;
}

/** The model's internal model as the event emitter it is (its typings lack `on`/`off`). */
type MouthHost = {
  on(event: "beforeModelUpdate", listener: () => void): void;
  off(event: "beforeModelUpdate", listener: () => void): void;
  coreModel: { setParameterValueById(id: string, value: number, weight?: number): void };
};

export default class Live2D extends BaseLayer {
  structure: {
    live2d: Container<Live2DModelWithInfo>;
    effect: Container;
  };
  layout_mode: "normal" | "three_models" = "normal";
  audioAdapter: PixiStoryAudioAdapter;
  private lipSyncConnection: PixiStoryLipSyncConnection | undefined;
  /** Stops the mouth that moves with the text (a line without voice, `LipSync` Text). */
  private textMouth: (() => void) | undefined;
  /** Stops the mouths that follow the voice. */
  private voiceMouth: (() => void) | undefined;
  /** The models holding the game's front and back depth locks (at most one each). */
  private depth_locks: { front?: Live2DModelWithInfo; back?: Live2DModelWithInfo } = {};
  current_sound?: Howl;
  constructor(data: ILive2DLayerData) {
    super(data);
    this.audioAdapter = data.audioAdapter ?? createHowlerStoryAudioAdapter();
    this.structure = {
      live2d: new Container<Live2DModelWithInfo>(),
      effect: new Container()
    };
    this.root.addChild(this.structure.live2d);
    this.root.addChild(this.structure.effect);
  }

  async draw(): Promise<void> {} // NOSONAR: intentional no-op override
  protected clear_content(): void {
    this.stop_speaking();
    this.clear();
    this.structure.effect.removeChildren();
    this.layout_mode = "normal";
    this.depth_locks = {};
  }
  set_style(stage_size?: [number, number], model_list: Live2DModelWithInfo[] = []): void {
    this.stage_size = stage_size ?? this.stage_size;
    let models = model_list;
    if (model_list.length === 0) {
      models = this.get_model_list();
    }
    models
      .filter((m) => m.visible)
      .forEach((model) => {
        const live2dTrueHeight = model.internalModel.originalHeight;
        const scale = this.stage_size[1] / live2dTrueHeight;
        model.x = this.stage_size[0] * model.live2DInfo.position[0];
        model.y = this.stage_size[1] * (model.live2DInfo.position[1] + 0.3);
        model.anchor.set(0.5);
        // 2.1: magic number fitting the model to the stage; the game draws models at 0.9 of
        // their size in three-models mode.
        model.scale.set(scale * 2.1 * (this.layout_mode === "normal" ? 1 : 0.9));
        model.live2DInfo.animations.forEach((a) => {
          a.root.position.set(
            this.stage_size[0] * model.live2DInfo.position[0],
            this.stage_size[1]
          );
          a.set_style(this.stage_size);
        });
      });
  }

  load = async (
    model_data: ILive2DModelDataCollection,
    motionPreload = MotionPreloadStrategy.ALL
  ) => {
    const model = await Live2DModelWithInfo.from(model_data.data, {
      autoFocus: false,
      autoHitTest: false,
      breathDepth: 0.2,
      ticker: Ticker.shared,
      motionPreload: motionPreload
    });
    model.visible = false;
    const internalModel = model.internalModel;
    if (internalModel instanceof Cubism4InternalModel) {
      internalModel.coreModel.setOverwriteFlagForModelCullings(true);
    }
    internalModel.extendParallelMotionManager(2);
    const alpha = new AlphaFilter(0);
    alpha.resolution = 2;
    model.filters = [alpha];
    model.live2DInfo.cid = model_data.cid;
    model.live2DInfo.costume = model_data.costume;
    this.structure.live2d.addChild(model);
    this.logger.log("Live2DPlayer", `${model_data.costume} init.`);
  };

  get_model_list = () => {
    return this.structure.live2d.children;
  };

  load_status = (): "loaded" | "ready" => {
    return this.structure.live2d.children.length > 0 ? "loaded" : "ready";
  };

  find = (costume: string) => {
    return this.get_model_list().find((l) => l.live2DInfo.costume === costume);
  };

  clear = () => {
    // `children` is live and destroying a model removes it, so walk a copy.
    [...this.get_model_list()].forEach((o) => o.destroy());
    this.logger.log("Live2DPlayer", "live2d stage clear.");
  };

  update_motion = async (
    motion_type: "Motion" | "Expression",
    costume: string,
    motion_index: number,
    to_last_frame: boolean = false
  ) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      let manager = model.internalModel.parallelMotionManager[0];
      if (motion_type === "Expression") {
        manager = model.internalModel.parallelMotionManager[1];
        // reset lipsync param to 0
        this.reset_lipsync_param(model);
      }
      await manager.startMotion(motion_type, motion_index, MotionPriority.FORCE, to_last_frame);
      model.live2DInfo.t_pose = false;
      // As in the game, a snippet only starts a motion: it settles here, and `wait_motion`
      // settles once the motion has played out (Auto waits on it). A motion set to its last
      // frame has nothing left to play.
      model.live2DInfo.wait_motion = to_last_frame
        ? Promise.resolve()
        : this.animation_controller.wrapper(
            () => {},
            () => manager.destroyed || manager.isFinished()
          );
    }
  };

  reset_lipsync_param = (model: Live2DModelWithInfo) => {
    (
      model.internalModel.coreModel as unknown as {
        setParameterValueById: (id: string, value: number, weight: number) => void;
      }
    ).setParameterValueById("ParamMouthOpenY", 0, 1);
  };

  show_model = async (costume: string, time: number) => {
    const model = this.find(costume);
    if (model?.live2DInfo.hidden === true) {
      model.visible = true;
      model.live2DInfo.hidden = false;
      await this.animation_controller.progress_wrapper((p) => {
        (model.filters![0] as AlphaFilter).alpha = p;
        model.live2DInfo.animations.forEach((a) => {
          a.root.alpha = p;
        });
      }, time);
    }
  };

  hide_model = async (costume: string, time: number) => {
    const model = this.find(costume);
    if (model?.live2DInfo.hidden === false) {
      model.live2DInfo.hidden = true;
      await this.animation_controller.progress_wrapper((p) => {
        (model.filters![0] as AlphaFilter).alpha = 1 - p;
        model.live2DInfo.animations.forEach((a) => {
          a.root.alpha = 1 - p;
        });
      }, time);
      model.visible = false;
    }
  };

  set_position = (costume: string, position: [number, number]) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      model.live2DInfo.position = position;
      this.set_style(this.stage_size, [model]);
    }
  };

  move = async (
    costume: string,
    from: [number, number] | undefined,
    to: [number, number],
    time: number
  ) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      let n_from = model.live2DInfo.position;
      if (from) {
        n_from = from;
      }
      if (n_from[0] === to[0] && n_from[1] === to[1]) return;
      await this.animation_controller.progress_wrapper((progress) => {
        model.live2DInfo.position[0] = (to[0] - n_from[0]) * progress + n_from[0];
        model.live2DInfo.position[1] = (to[1] - n_from[1]) * progress + n_from[1];
        this.set_style(this.stage_size, [model]);
      }, time);
    }
  };

  /**
   * Shakes a model along one axis (the layout's ShakeX/ShakeY, DOTween ShakePosition with
   * vibrato 10, randomness 90° and fade-out), then puts it back exactly where it started.
   * `strength` is a fraction of the stage along that axis.
   */
  shake_model = async (costume: string, axis: "x" | "y", time: number, strength: number) => {
    const model = this.find(costume);
    if (!model) return;
    const start: [number, number] = [...model.live2DInfo.position];
    const index = axis === "x" ? 0 : 1;
    const keys = shake_keys(time, strength);
    await this.animation_controller.progress_wrapper((progress) => {
      const position: [number, number] = [...start];
      position[index] += shake_offset(keys, progress);
      model.live2DInfo.position = position;
      this.set_style(this.stage_size, [model]);
    }, time);
    model.live2DInfo.position = start;
    this.set_style(this.stage_size, [model]);
  };

  /**
   * Orders a model like the game's layout depth. Front and Back take that lock (at most one model
   * holds each) and put the model on top or at the bottom; Reset drops the model's lock.
   * `to_front` (talkers, movers, appearing characters) then raises the model to the top, or just
   * below another model holding the front lock, unless the model holds the back lock.
   */
  arrange_depth = (costume: string, depth: CharacterLayoutDepthType, to_front = false) => {
    const model = this.find(costume);
    if (!model) return;
    const list = this.structure.live2d;
    const locks = this.depth_locks;
    // A lock held by a model that has left the stage no longer counts.
    if (locks.front && !list.children.includes(locks.front)) locks.front = undefined;
    if (locks.back && !list.children.includes(locks.back)) locks.back = undefined;
    switch (depth) {
      case CharacterLayoutDepthType.Front:
        locks.front = model;
        if (locks.back === model) locks.back = undefined;
        break;
      case CharacterLayoutDepthType.Back:
        locks.back = model;
        if (locks.front === model) locks.front = undefined;
        model.removeFromParent();
        list.addChildAt(model, 0);
        return;
      case CharacterLayoutDepthType.Reset:
        if (locks.front === model) locks.front = undefined;
        if (locks.back === model) locks.back = undefined;
        break;
    }
    if ((depth !== CharacterLayoutDepthType.Front && !to_front) || locks.back === model) return;
    model.removeFromParent();
    const front = locks.front === model ? undefined : locks.front;
    if (front) list.addChildAt(model, list.children.indexOf(front));
    else list.addChild(model);
  };

  /**
   * Sets the model's mouth every frame from `open` until the returned stop runs, which also
   * shuts the mouth.
   */
  private drive_mouth = (model: Live2DModelWithInfo, open: () => number) => {
    const internal = model.internalModel as unknown as MouthHost;
    const listener = () => internal.coreModel.setParameterValueById("ParamMouthOpenY", open(), 1);
    internal.on("beforeModelUpdate", listener);
    return () => {
      internal.off("beforeModelUpdate", listener);
      if (!model.destroyed) this.reset_lipsync_param(model);
    };
  };

  /** Shuts the mouths of `costumes` (a talk line with `LipSync` Close). */
  reset_mouth = (costumes: string[]) => {
    costumes.forEach((costume) => {
      const model = this.find(costume);
      if (model) this.reset_lipsync_param(model);
    });
  };

  /**
   * Plays a voice and moves the speakers' mouths with it as the game does: each frame the
   * voice level (RMS) gives a mouth target (`voice_mouth_target`) the mouth eases toward
   * (`smooth_mouth`).
   */
  speak = (costumes: string[], sound: Howl, volume: number) => {
    this.stop_speaking();
    const models = costumes.map((c) => this.find(c)).filter((m) => !!m);
    if (models.length === 0) return;

    const connection = this.audioAdapter.connectLipSync(sound);
    this.lipSyncConnection = connection ?? undefined;
    this.current_sound = sound;
    models.forEach((model) =>
      this.arrange_depth(model.live2DInfo.costume, CharacterLayoutDepthType.None, true)
    );
    if (connection) {
      const analyser = connection.analyser;
      const samples = new Float32Array(analyser.fftSize);
      const hooks = models.map((model) => {
        let mouth = 0;
        this.reset_lipsync_param(model);
        model.live2DInfo.speaking = true;
        const stop = this.drive_mouth(model, () => {
          analyser.getFloatTimeDomainData(samples);
          mouth = smooth_mouth(voice_mouth_target(rms(samples)), mouth);
          return mouth;
        });
        return () => {
          stop();
          model.live2DInfo.speaking = false;
        };
      });
      this.voiceMouth = () => hooks.forEach((stop) => stop());
    }

    this.audioAdapter.once(sound, "end", () => {
      if (this.current_sound === sound) {
        this.stop_voice_mouth();
        this.lipSyncConnection?.disconnect();
        this.lipSyncConnection = undefined;
        this.current_sound = undefined;
      }
    });
    this.audioAdapter.setVolume(sound, volume);
    this.audioAdapter.play(sound);
  };
  private stop_voice_mouth = () => {
    this.voiceMouth?.();
    this.voiceMouth = undefined;
  };
  /**
   * Moves the mouths of `costumes` while a line without voice types out (`LipSync` Text): the
   * mouth opens with each new character and closes between them, and shuts when it stops.
   */
  speak_text = (costumes: string[], open: () => number) => {
    this.stop_text_speaking();
    const models = costumes.map((c) => this.find(c)).filter((m) => !!m);
    if (models.length === 0) return;
    const hooks = models.map((model) => {
      this.arrange_depth(model.live2DInfo.costume, CharacterLayoutDepthType.None, true);
      return this.drive_mouth(model, open);
    });
    this.textMouth = () => hooks.forEach((off) => off());
  };
  stop_text_speaking = () => {
    this.textMouth?.();
    this.textMouth = undefined;
  };
  stop_speaking = () => {
    this.stop_text_speaking();
    this.stop_voice_mouth();
    this.lipSyncConnection?.disconnect();
    this.lipSyncConnection = undefined;
    if (this.current_sound) {
      this.audioAdapter.off(this.current_sound, "end");
      this.audioAdapter.stop(this.current_sound);
    }
    this.current_sound = undefined;
  };

  add_effect = (costume: string, ani_type: "hologram" = "hologram") => {
    const model = this.find(costume);
    if (model) {
      if (ani_type === "hologram") {
        // add hologram animation
        const hologram = new Hologram(this.textures);
        this.structure.effect.addChild(hologram.root);
        this.logger.log("Live2DPlayer", hologram);
        model.live2DInfo.animations.push(hologram);
        // start() runs until the effect is destroyed, so don't await it here;
        // report startup/runtime rejection while preserving that cancellation lifetime.
        Promise.resolve(hologram.start()).catch((error: unknown) => {
          this.logger.warn("Live2DPlayer", `Hologram animation failed for ${costume}:`, error);
        });
        // set alpha equals model alpha
        hologram.root.alpha = (model.filters![0] as AlphaFilter).alpha;
        // add filter
        const filter = new ColorMatrixFilter();
        filter.resolution = 2;
        /*
        R = a*R + b*G + c*B + d*A + e
        G = f*R + g*G + h*B + i*A + j
        B = k*R + l*G + m*B + n*A + o
        A = p*R + q*G + r*B + s*A + t
        */
        const R = [1.2, 0, 0, 0, 0];
        const G = [0, 1.2, 0, 0, 0];
        const B = [0, 0, 1.2, 0, 0];
        const A = [0, 0, 0, 0.8, 0];
        filter.matrix = R.concat(G, B, A) as ColorMatrix;
        model.filters?.push(filter);
      }
      this.set_style(this.stage_size, [model]);
    }
  };
  remove_effect = (costume: string, ani_type: "hologram" = "hologram") => {
    const model = this.find(costume);
    if (model) {
      if (ani_type === "hologram") {
        // remove filter
        let idx = model.filters!.findIndex((f) => f instanceof ColorMatrixFilter);
        if (idx !== -1) {
          model.filters?.splice(idx, 1);
        }
        // remove animation
        idx = model.live2DInfo.animations.findIndex((a) => a instanceof Hologram);
        if (idx !== -1) {
          model.live2DInfo.animations[idx].destroy();
          model.live2DInfo.animations.splice(idx, 1);
        }
      }
    }
  };

  destroy() {
    this.stop_speaking();
    this.structure.live2d.children.forEach((m) => m.destroy());
  }
}

class Live2DModelWithInfo extends Live2DModel {
  public live2DInfo: Ilive2DModelInfo;
  constructor(options?: Live2DModelOptions) {
    super(options);
    this.live2DInfo = Live2DModelWithInfo.createLive2DInfo();
  }

  /**
   * Builds the default model info. Kept out of the constructor body so the
   * constructor stays free of promise construction (S7059); it is called
   * synchronously, so initialization timing is unchanged.
   */
  private static createLive2DInfo(): Ilive2DModelInfo {
    return {
      cid: -1,
      costume: "",
      position: [0.5, 0.5],
      t_pose: true,
      hidden: true,
      speaking: false,
      wait_motion: Promise.resolve(),
      animations: []
    };
  }
  destroy() {
    this.live2DInfo.animations.forEach((a) => a.destroy());
    // disconnect analyzer
    this.stopSpeaking();
    super.destroy();
  }
}
