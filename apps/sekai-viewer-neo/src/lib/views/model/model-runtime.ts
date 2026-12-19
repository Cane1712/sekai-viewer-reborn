// Browser-only model stages for the model viewer: a Live2D model (Pixi 7 with the Cubism 4
// runtime) or a chibi (Spine 4.1). Ported from apps/media-lab-site (src/lib/story/
// story-model-resolver.ts, src/lib/live2d/live2d-model-loader.ts, src/lib/chibi/*): the same
// asset paths and fallbacks, in one small module. Everything is imported on demand, so pages
// that never show a model never load Pixi.

import { asset } from "$app/paths";
import type { AssetPath } from "$app/types";
import type { Bone } from "@esotericsoftware/spine-pixi";
import { assets } from "#lib/data/assets.js";
import {
  adjustBone,
  defaultPlayback,
  FRAME_SECONDS,
  type BoneAdjustment,
  type BoneKind,
  type ChibiPlayback
} from "./chibi-controls.js";
import type { Live2dListItem } from "./model-list.js";

/** How the visitor has moved the model: zoom factor and offset from the centre, in pixels. */
export type ModelView = { readonly zoom: number; readonly x: number; readonly y: number };
export const initialView: ModelView = { zoom: 1, x: 0, y: 0 };
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;

/** A Live2D parameter: its ID and range. */
export type ModelParameter = {
  readonly id: string;
  readonly min: number;
  readonly max: number;
  readonly initial: number;
};

/** A chibi's playback and the bones moved on top of its pose. */
export type ChibiStageControls = {
  hasBone(name: string): boolean;
  setPlayback(playback: ChibiPlayback): void;
  /** Plays one frame on while paused. */
  step(): void;
  setBones(adjustments: readonly BoneAdjustment[]): void;
};

/** A model on a stage the viewer controls. */
export type ModelStage = {
  readonly motions: readonly string[];
  readonly expressions: readonly string[];
  /** The model's parameters (none for a chibi). */
  readonly parameters: readonly ModelParameter[];
  /**
   * Plays motion `name`, first downloading its file (Live2D loads each one when first chosen).
   * Resolves true once it plays, false when its file could not load. A later choice on the same
   * track (motion or expression) plays instead of one still downloading.
   */
  playMotion(name: string): Promise<boolean>;
  /** Plays expression `name` as `playMotion` plays a motion. */
  playExpression(name: string): Promise<boolean>;
  /** The parameters' values as last drawn, in the order of `parameters`. */
  parameterValues(): Float32Array;
  /** Holds parameter `id` at `value` over motions and physics; null lets it move again. */
  setParameter(id: string, value: number | null): void;
  /** A chibi's playback and bone controls (none for Live2D). */
  readonly chibi?: ChibiStageControls;
  setView(view: ModelView): void;
  /** Fits the canvas to its host after the host changed size. */
  resize(): void;
  /** The stage as a PNG, over `background` (a CSS color) or transparent. */
  snapshot(background: string | null): Promise<Blob | null>;
  destroy(): void;
};

const abortError = (): Error => {
  const error = new Error("Model loading was aborted");
  error.name = "AbortError";
  return error;
};

const checkAborted = (signal: AbortSignal): void => {
  if (signal.aborted) throw abortError();
};

const absolute = (url: string): string => new URL(url, location.href).href;
const live2dUrl = (path: string): string => absolute(assets.url("live2d", path));

const fetchJson = async <T>(path: string, signal: AbortSignal): Promise<T | null> => {
  const response = await fetch(live2dUrl(path), { signal }).catch(() => null);
  checkAborted(signal);
  if (!response?.ok) return null;
  return (await response.json().catch(() => null)) as T | null;
};

/** JSON at `path`, or at its lowercase spelling (the mirror lowercases some paths). */
const fetchJsonEither = async <T>(path: string, signal: AbortSignal): Promise<T | null> =>
  (await fetchJson<T>(path, signal)) ??
  (path.toLowerCase() === path ? null : fetchJson<T>(path.toLowerCase(), signal));

const exists = async (path: string, signal: AbortSignal): Promise<boolean> => {
  const response = await fetch(live2dUrl(path), { method: "HEAD", signal }).catch(() => null);
  checkAborted(signal);
  return response !== null && response.status < 400;
};

// ---- Live2D model data ----

type MotionNames = { motions?: unknown; expressions?: unknown };
type Model3 = {
  url?: string;
  FileReferences: {
    Moc: string;
    Physics?: string;
    Textures: string[];
    Motions?: unknown;
    Expressions?: unknown;
  };
};

const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Reductions of a model base name that find its shared motion folder. */
const motionBaseReductions: readonly [RegExp, (name: string) => string][] = [
  [/^v2_clb\d{2}_/, (name) => name.replace(/v2_clb\d{2}_/, "v2_")],
  [
    /_back(?:\d{2})?$/,
    (name) =>
      `${name
        .replace(/_back(?:\d{2})?$/, "")
        .split("_")
        .slice(0, 2)
        .join("_")}_back`
  ],
  [/\d{2}$/, (name) => name.replace(/\d{2}$/, "")]
];

/** The motion folder of a model and the motion and facial names it lists. */
const findMotionBase = async (
  item: Live2dListItem,
  signal: AbortSignal
): Promise<{ base: string; motions: string[]; expressions: string[] } | null> => {
  let modelDir = item.modelPath.split("/").slice(0, -1).join("/");
  const lower = modelDir.toLowerCase();
  if (lower.includes("v2/collabo/21_miku")) modelDir = modelDir.replace("collabo", "main");
  else if (lower.includes("v2/collabo/egg")) modelDir = modelDir.split("/").slice(0, -1).join("/");

  const attempt = (baseName: string) =>
    fetchJsonEither<MotionNames>(
      `live2d/motion/${modelDir}/${baseName}_motion_base/BuildMotionData.json`,
      signal
    );

  let baseName = item.modelBase;
  let data = await attempt(baseName);
  if (data === null) {
    const reduction = motionBaseReductions.find(([pattern]) => pattern.test(baseName));
    if (reduction) {
      baseName = reduction[1](baseName);
      data = await attempt(baseName);
    }
  }
  while (data === null && baseName.split("_").length > 1) {
    baseName = baseName.split("_").slice(0, -1).join("_");
    data = await attempt(baseName);
  }
  if (data === null) return null;
  return {
    base: `${modelDir}/${baseName}_motion_base`,
    motions: names(data.motions),
    expressions: names(data.expressions)
  };
};

/** The model's settings with absolute motion URLs, and its motion and expression names. */
const resolveLive2d = async (item: Live2dListItem, signal: AbortSignal) => {
  const modelDir = `live2d/model/${item.modelPath}/`;
  const [model3, build, motionBase] = await Promise.all([
    fetchJsonEither<Model3>(`${modelDir}${item.modelFile}`, signal),
    fetchJsonEither<{ AdditionalMotionData?: unknown }>(`${modelDir}buildmodeldata.asset`, signal),
    findMotionBase(item, signal)
  ]);
  if (model3 === null || typeof model3.FileReferences !== "object") {
    throw new Error("Live2D model settings are missing");
  }
  const refs = model3.FileReferences;
  // The mirror lowercases some file names: use whichever spelling exists.
  const existing = async (file: string): Promise<string> =>
    (await exists(`${modelDir}${file}`, signal)) ? file : file.toLowerCase();
  refs.Moc = await existing(refs.Moc);
  if (refs.Physics) refs.Physics = await existing(refs.Physics);
  refs.Textures = await Promise.all(refs.Textures.slice(0, 32).map(existing));

  const motions: { name: string; file: string }[] = (motionBase?.motions ?? []).map((name) => ({
    name,
    file: live2dUrl(`live2d/motion/${motionBase?.base}/motion/${name}.motion3.json`)
  }));
  if (Array.isArray(build?.AdditionalMotionData) && build.AdditionalMotionData.length > 0) {
    const additional = await fetchJsonEither<MotionNames>(
      `${modelDir}motions/BuildMotionData.json`,
      signal
    );
    // A model's own motions can repeat a shared one's name: the shared one stays.
    const seen = new Set(motions.map(({ name }) => name));
    for (const name of names(additional?.motions).slice(0, 512)) {
      if (seen.has(name)) continue;
      seen.add(name);
      motions.push({ name, file: live2dUrl(`${modelDir}motions/${name}.motion3.json`) });
    }
  }
  const expressions = (motionBase?.expressions ?? []).map((name) => ({
    name,
    file: live2dUrl(`live2d/motion/${motionBase?.base}/facial/${name}.motion3.json`)
  }));

  model3.url = live2dUrl(`${modelDir}${item.modelFile}`);
  refs.Expressions = [];
  refs.Motions = {
    Motion: motions.map(({ file }) => ({ File: file, FadeInTime: 0.5, FadeOutTime: 0.1 })),
    Expression: expressions.map(({ file }) => ({ File: file, FadeInTime: 0.1, FadeOutTime: 0.1 }))
  };
  return {
    settings: model3,
    motions: motions.map(({ name }) => name),
    expressions: expressions.map(({ name }) => name)
  };
};

// ---- runtimes ----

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

type Pixi = typeof import("pixi.js");

/** The parts of a Cubism Core model's parameters the viewer reads and writes. */
type CoreModel = {
  parameters: {
    count: number;
    ids: string[];
    minimumValues: Float32Array;
    maximumValues: Float32Array;
    defaultValues: Float32Array;
    values: Float32Array;
  };
};

const createApp = (pixi: Pixi, host: HTMLElement) => {
  const app = new pixi.Application({
    antialias: true,
    autoDensity: true,
    backgroundAlpha: 0,
    resolution: Math.max(1, window.devicePixelRatio || 1),
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight)
  });
  const canvas = app.view as HTMLCanvasElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  host.append(canvas);
  return { app, canvas };
};

/** Draws the freshly rendered canvas over `background` into a PNG. */
const toPng = (source: HTMLCanvasElement, background: string | null): Promise<Blob | null> => {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const context = out.getContext("2d");
  if (context === null) return Promise.resolve(null);
  if (background !== null) {
    context.fillStyle = background;
    context.fillRect(0, 0, out.width, out.height);
  }
  context.drawImage(source, 0, 0);
  return new Promise((resolve) => out.toBlob(resolve, "image/png"));
};

/** Stage pictures (PNGs) next to each other, left to right, as one PNG over `background`. */
export const joinPngs = async (
  parts: readonly Blob[],
  background: string | null
): Promise<Blob | null> => {
  const images = await Promise.all(parts.map((part) => createImageBitmap(part)));
  const out = document.createElement("canvas");
  out.width = images.reduce((sum, image) => sum + image.width, 0);
  out.height = Math.max(0, ...images.map((image) => image.height));
  const context = out.getContext("2d");
  if (context !== null && background !== null) {
    context.fillStyle = background;
    context.fillRect(0, 0, out.width, out.height);
  }
  let x = 0;
  for (const image of images) {
    context?.drawImage(image, x, Math.round((out.height - image.height) / 2));
    x += image.width;
    image.close();
  }
  if (context === null) return null;
  return new Promise((resolve) => out.toBlob(resolve, "image/png"));
};

type Placeable = {
  scale: { set(x: number, y?: number): void };
  position: { set(x: number, y: number): void };
};

/** Places a model of `width` × `height` (and origin `left`, `top`) in the middle of the stage. */
const place = (
  object: Placeable,
  stage: { width: number; height: number },
  bounds: { left: number; top: number; width: number; height: number },
  fill: number,
  view: ModelView
): void => {
  const scale =
    Math.min((stage.width * fill) / bounds.width, (stage.height * fill) / bounds.height) *
    view.zoom;
  object.scale.set(scale);
  object.position.set(
    stage.width / 2 - (bounds.left + bounds.width / 2) * scale + view.x,
    stage.height / 2 - (bounds.top + bounds.height / 2) * scale + view.y
  );
};

/** Loads `item` onto a new canvas in `host`. */
export const loadLive2dStage = async (
  host: HTMLElement,
  item: Live2dListItem,
  signal: AbortSignal
): Promise<ModelStage> => {
  const [pixi, resolved] = await Promise.all([
    import("pixi.js"),
    resolveLive2d(item, signal),
    ensureCubismCore()
  ]);
  checkAborted(signal);
  const cubism4 = await import("@sekai-world/pixi-live2d-display-mulmotion/cubism4");
  cubism4.config.logLevel = cubism4.config.LOG_LEVEL_ERROR;
  cubism4.config.sound = false;
  checkAborted(signal);

  const { app, canvas } = createApp(pixi, host);
  let model: InstanceType<typeof cubism4.Live2DModel> | null = null;
  try {
    model = await cubism4.Live2DModel.from(resolved.settings as never, {
      autoUpdate: true,
      ticker: app.ticker,
      autoHitTest: false,
      autoFocus: false
    });
    checkAborted(signal);
  } catch (error) {
    model?.destroy();
    app.destroy(true, { children: true, texture: true, baseTexture: true });
    throw error;
  }
  const loaded = model;
  loaded.internalModel.extendParallelMotionManager(2);
  app.stage.addChild(loaded as never);
  const bounds = {
    left: 0,
    top: 0,
    width: loaded.internalModel.width,
    height: loaded.internalModel.height
  };
  loaded.anchor.set(0, 0);
  let view = initialView;
  const layout = (): void => place(loaded, app.screen, bounds, 0.95, view);
  layout();

  // Parameters the visitor holds are written after the motions (so physics follows them) and
  // again just before the model is drawn (over blinking, expressions and physics).
  const core = (loaded.internalModel.coreModel as unknown as { getModel(): CoreModel }).getModel()
    .parameters;
  const parameters: ModelParameter[] = Array.from(core.ids, (id, index) => ({
    id,
    min: core.minimumValues[index] ?? 0,
    max: core.maximumValues[index] ?? 0,
    initial: core.defaultValues[index] ?? 0
  }));
  const held = new Map<number, number>();
  const drawn = new Float32Array(core.count);
  const hold = (): void => {
    for (const [index, value] of held) core.values[index] = value;
  };
  // The internal model is an event emitter; its typings leave that out.
  const events = loaded.internalModel as unknown as {
    on(event: "afterMotionUpdate" | "beforeModelUpdate", listener: () => void): void;
  };
  events.on("afterMotionUpdate", hold);
  events.on("beforeModelUpdate", () => {
    hold();
    drawn.set(core.values);
  });

  // Motions and expressions play on their own tracks (0, 1). Each file downloads when first
  // chosen (the plugin keeps it after); only the track's latest choice starts once it is in.
  const requests = [0, 0];
  const play = async (
    slot: number,
    group: "Motion" | "Expression",
    index: number
  ): Promise<boolean> => {
    if (index < 0) return false;
    const request = ++requests[slot];
    const motion = await loaded.internalModel.motionManager
      .loadMotion(group, index)
      .catch(() => undefined);
    if (motion === undefined) return false;
    if (request === requests[slot]) {
      void loaded.internalModel.parallelMotionManager[slot]?.startMotion(
        group,
        index,
        cubism4.MotionPriority.FORCE
      );
    }
    return true;
  };

  return {
    motions: resolved.motions,
    expressions: resolved.expressions,
    parameters,
    playMotion: (name) => play(0, "Motion", resolved.motions.indexOf(name)),
    playExpression: (name) => play(1, "Expression", resolved.expressions.indexOf(name)),
    parameterValues: () => drawn.slice(),
    setParameter: (id, value) => {
      const index = core.ids.indexOf(id);
      if (index < 0) return;
      if (value === null) held.delete(index);
      else held.set(index, value);
    },
    setView: (next) => {
      view = next;
      layout();
    },
    resize: () => {
      app.renderer.resize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
      layout();
    },
    snapshot: (background) => {
      app.renderer.render(app.stage);
      return toPng(canvas, background);
    },
    destroy: () => {
      loaded.destroy({ children: true, texture: true, baseTexture: true });
      app.destroy(true, { children: true, texture: true, baseTexture: true });
    }
  };
};

// ---- chibi ----

/** Chibi families: each shares one skeleton; models live in the JP bucket only. */
const chibiFamilies = [
  {
    prefix: "sd_mob",
    folder: "area_sd/sd_mob",
    skeleton: "area_sd/sd_mob/base_model_mob/sd_mob.skel"
  },
  {
    prefix: "v2_sd_",
    folder: "area_sd/v2_sd_main",
    skeleton: "area_sd/v2_sd_main/v2_base_model/v2_sd_main.skel"
  },
  { prefix: "sd_", folder: "area_sd/sd_main", skeleton: "area_sd/sd_main/base_model/sd_main.skel" }
] as const;

/** The default animation, as in the other viewers: the first `*pose_default`. */
export const defaultChibiAnimation = (animations: readonly string[]): string =>
  animations.find((name) => name.endsWith("pose_default")) ?? animations[0] ?? "";

/**
 * The motion a Live2D model opens with, so it does not stand in its rest pose: a plain pose or a
 * normal motion when it has one.
 */
export const defaultLive2dMotion = (motions: readonly string[]): string | null =>
  motions.find((name) => /(?:^|-)pose(?:$|-)/.test(name)) ??
  motions.find((name) => name.includes("normal")) ??
  motions[0] ??
  null;

const skeletons = new Map<string, Promise<Uint8Array>>();

export const loadChibiStage = async (
  host: HTMLElement,
  modelName: string,
  signal: AbortSignal
): Promise<ModelStage> => {
  const family = chibiFamilies.find(({ prefix }) => modelName.startsWith(prefix));
  if (!family || !/^[a-z0-9_]+$/.test(modelName)) throw new Error("Unknown chibi model");
  const jp = (path: string): string => absolute(assets.url("jp", path));
  const folder = `${family.folder}/${modelName}/`;
  const skeletonUrl = jp(family.skeleton);
  let skeleton = skeletons.get(skeletonUrl);
  if (skeleton === undefined) {
    skeleton = fetch(skeletonUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Chibi skeleton ${response.status}`);
        return response.arrayBuffer();
      })
      .then((buffer) => new Uint8Array(buffer));
    skeletons.set(skeletonUrl, skeleton);
    skeleton.catch(() => skeletons.delete(skeletonUrl));
  }
  const [pixi, spine, atlasText, skeletonBytes] = await Promise.all([
    import("pixi.js"),
    import("@esotericsoftware/spine-pixi"),
    fetch(jp(`${folder}sekai_atlas.atlas.txt`), { signal }).then((response) => {
      if (!response.ok) throw new Error(`Chibi atlas ${response.status}`);
      return response.text();
    }),
    skeleton
  ]);
  checkAborted(signal);

  const atlas = new spine.TextureAtlas(atlasText);
  // Main and v2 atlases hold premultiplied colors; the mob family has straight alpha.
  const premultiplied = atlas.pages.every((page) => page.pma);
  const baseTexture = new pixi.BaseTexture(
    new pixi.ImageResource(jp(`${folder}sekai_atlas.png`), {
      autoLoad: false,
      createBitmap: false,
      crossorigin: "anonymous"
    }),
    { alphaMode: premultiplied ? pixi.ALPHA_MODES.PMA : pixi.ALPHA_MODES.UNPACK }
  );
  let object: InstanceType<typeof spine.Spine>;
  try {
    await baseTexture.resource.load();
    checkAborted(signal);
    for (const page of atlas.pages) page.setTexture(spine.SpineTexture.from(baseTexture));
    const parser = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas));
    object = new spine.Spine(parser.readSkeletonData(skeletonBytes), { autoUpdate: false });
  } catch (error) {
    // Aborted (another costume was chosen) or broken: free the texture it was loading.
    baseTexture.destroy();
    atlas.dispose();
    throw error;
  }
  object.state.data.defaultMix = 0;
  const animations = object.skeleton.data.animations.map((animation) => animation.name);
  const local = object.getLocalBounds();
  const bounds = { left: local.x, top: local.y, width: local.width, height: local.height };

  // Playback: the speed is the animation state's time scale; paused, the ticker leaves it.
  let playback = defaultPlayback;
  const { app, canvas } = createApp(pixi, host);
  app.stage.addChild(object);
  app.ticker.add(() => {
    if (!playback.paused) object.update(app.ticker.deltaMS / 1000);
  });
  let view = initialView;
  // Flipped, the skeleton mirrors around its origin: so do its bounds.
  const layout = (): void =>
    place(
      object,
      app.screen,
      playback.flip ? { ...bounds, left: -(bounds.left + bounds.width) } : bounds,
      0.8,
      view
    );
  layout();

  // Bones the visitor moved: applied each frame after the animation posed the skeleton (the
  // runtime calls `updateWorldTransform` right after `state.apply`), then put back, so the next
  // frame's animation starts from its own pose.
  const skeletonState = object.skeleton;
  const updateWorld = skeletonState.updateWorldTransform.bind(skeletonState);
  let moved: { bone: Bone; kind: BoneKind; value: number }[] = [];
  skeletonState.updateWorldTransform = () => {
    if (moved.length === 0) {
      updateWorld();
      return;
    }
    const saved = moved.map(({ bone }) => [bone.rotation, bone.scaleX, bone.scaleY] as const);
    for (const { bone, kind, value } of moved) adjustBone(bone, kind, value);
    updateWorld();
    moved.forEach(({ bone }, index) => {
      const [rotation, scaleX, scaleY] = saved[index] ?? [bone.rotation, bone.scaleX, bone.scaleY];
      bone.rotation = rotation;
      bone.scaleX = scaleX;
      bone.scaleY = scaleY;
    });
  };

  return {
    motions: animations,
    expressions: [],
    parameters: [],
    // The animations come with the skeleton: nothing to download.
    playMotion: (name) => {
      if (!animations.includes(name)) return Promise.resolve(false);
      object.state.setAnimation(0, name, playback.loop);
      return Promise.resolve(true);
    },
    playExpression: () => Promise.resolve(false),
    parameterValues: () => new Float32Array(0),
    setParameter: () => {},
    chibi: {
      hasBone: (name) => skeletonState.findBone(name) !== null,
      setPlayback: (next) => {
        const flipped = next.flip !== playback.flip;
        playback = next;
        object.state.timeScale = next.speed;
        const current = object.state.getCurrent(0);
        if (current) current.loop = next.loop;
        skeletonState.scaleX = next.flip ? -1 : 1;
        if (flipped) layout();
      },
      step: () => {
        // One frame of the animation, whatever the speed.
        const speed = object.state.timeScale;
        object.state.timeScale = 1;
        object.update(FRAME_SECONDS);
        object.state.timeScale = speed;
      },
      setBones: (adjustments) => {
        moved = adjustments.flatMap(({ bone: name, kind, value }) => {
          const bone = skeletonState.findBone(name);
          return bone === null ? [] : [{ bone, kind, value }];
        });
      }
    },
    setView: (next) => {
      view = next;
      layout();
    },
    resize: () => {
      app.renderer.resize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
      layout();
    },
    snapshot: (background) => {
      app.renderer.render(app.stage);
      return toPng(canvas, background);
    },
    destroy: () => {
      app.stage.removeChildren();
      object.destroy({ children: true });
      atlas.dispose();
      baseTexture.destroy();
      app.destroy(true);
    }
  };
};

/** The model list on the Live2D bucket. */
export const fetchModelList = async (signal: AbortSignal): Promise<unknown> => {
  const response = await fetch(live2dUrl("live2d/model_list.json"), { signal });
  if (!response.ok) throw new Error(`Model list ${response.status}`);
  return response.json();
};
