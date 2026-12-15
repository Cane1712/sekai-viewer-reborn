// Reborn's chibi player plus loading a model without a stage, and the multi-model scene and
// capture interfaces.
import { CHIBI_ATLAS_TEXTURE_FILE, type ChibiModelDescriptor } from "#lib/chibi/chibi-model.js";

export interface ChibiAssetResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type ChibiAssetFetcher = (url: string, signal?: AbortSignal) => Promise<ChibiAssetResponse>;

export interface ChibiSpineModelInput {
  atlasText: string;
  textureUrl: string;
  skeletonBytes: Uint8Array;
}

/** One Spine model, already bound to its atlas texture. */
export interface ChibiSpineModel {
  readonly animationNames: readonly string[];
  setAnimation(name: string, loop: boolean): void;
  destroy(): void;
}

/** One canvas inside a host element, showing at most one model. */
export interface ChibiStage {
  show(model: ChibiSpineModel): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

export interface ChibiSceneTransform {
  scale: number;
  flip: boolean;
  /** Degrees, clockwise. */
  rotation: number;
}

export interface ChibiRecordOptions {
  fps: number;
  /** Longest side of the output, in pixels. */
  dimension: number;
  /** Seconds; the longest current animation when omitted. */
  length?: number;
  mimeType: string;
  onProgress?: (elapsed: number, total: number) => void;
  signal?: AbortSignal;
}

export interface ChibiFrameCaptureOptions {
  fps: number;
  dimension: number;
  length?: number;
  /** Called once with the output size before the first frame. */
  onStart?: (width: number, height: number, frameCount: number) => void;
  onFrame: (rgba: Uint8ClampedArray, index: number, total: number) => void | Promise<void>;
  signal?: AbortSignal;
}

/**
 * One canvas showing several models at once, in the order given to `setModels`; each can be
 * dragged on the stage.
 */
export interface ChibiScene {
  setModels(entries: readonly { id: number; model: ChibiSpineModel }[]): void;
  setAnimation(id: number, name: string): boolean;
  setTransform(id: number, transform: ChibiSceneTransform): void;
  setVisible(id: number, visible: boolean): void;
  setShadow(id: number, shadow: boolean): void;
  resize(width: number, height: number): void;
  /** PNG of the visible models, cropped to them. */
  screenshot(): Promise<Blob | null>;
  record(options: ChibiRecordOptions): Promise<Blob>;
  /**
   * Steps the animations frame by frame (not in real time) and hands each frame's RGBA
   * pixels to `onFrame`, for the image formats (GIF, animated WebP, PNG sequence).
   */
  captureFrames?(options: ChibiFrameCaptureOptions): Promise<{ width: number; height: number }>;
  destroy(): void;
}

export interface ChibiSpineRuntime {
  createStage(host: HTMLElement): ChibiStage;
  createModel(input: ChibiSpineModelInput): Promise<ChibiSpineModel>;
  createScene?(host: HTMLElement): ChibiScene;
}

/** Lets tests run without importing Pixi, creating a canvas, or requiring WebGL. */
export interface ChibiRuntimeFacade {
  loadSpine(): Promise<ChibiSpineRuntime>;
  fetchAsset: ChibiAssetFetcher;
}

export interface ChibiPlaybackOptions {
  loop: boolean;
}

export interface ChibiModelResource {
  readonly descriptor: ChibiModelDescriptor;
  readonly animations: readonly string[];
  /** Returns false when the model has no animation with this name. */
  setAnimation(name: string, options?: Partial<ChibiPlaybackOptions>): boolean;
  resize(width: number, height: number): void;
  destroy(): void;
}

export interface ChibiPlayer {
  /** Loads one model without a stage, for a shared scene. */
  loadModel(
    descriptor: ChibiModelDescriptor,
    signal: AbortSignal
  ): Promise<{ spine: ChibiSpineRuntime; model: ChibiSpineModel }>;
  load(
    descriptor: ChibiModelDescriptor,
    host: HTMLElement,
    signal: AbortSignal
  ): Promise<ChibiModelResource>;
}

/**
 * Lists the texture page names of a Spine atlas: the first non-empty line and
 * every non-empty line that follows a blank line.
 */
export const readChibiAtlasPageNames = (atlasText: string): string[] => {
  const pageNames: string[] = [];
  let atPageStart = true;

  for (const rawLine of atlasText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "") {
      atPageStart = true;
    } else if (atPageStart) {
      pageNames.push(line);
      atPageStart = false;
    }
  }

  return pageNames;
};

const assertSingleKnownTexturePage = (atlasText: string): void => {
  const pageNames = readChibiAtlasPageNames(atlasText);
  if (pageNames.length !== 1 || pageNames[0] !== CHIBI_ATLAS_TEXTURE_FILE) {
    throw new Error(
      `Chibi atlas must name exactly one texture page "${CHIBI_ATLAS_TEXTURE_FILE}", got: ${pageNames.join(", ") || "none"}`
    );
  }
};

/** The model's own atlas, or the skeleton its whole family shares. */
export type ChibiAssetKind = "atlas" | "skeleton";

/** A model asset the host answered with a non-success status. */
export class ChibiAssetLoadError extends Error {
  readonly asset: ChibiAssetKind;
  readonly status: number;

  constructor(asset: ChibiAssetKind, status: number) {
    super(`Failed to load Chibi ${asset} (${status})`);
    this.name = "ChibiAssetLoadError";
    this.asset = asset;
    this.status = status;
  }
}

const fetchOk = async (
  fetchAsset: ChibiAssetFetcher,
  url: string,
  asset: ChibiAssetKind,
  signal?: AbortSignal
): Promise<ChibiAssetResponse> => {
  const response = await fetchAsset(url, signal);
  if (!response.ok) throw new ChibiAssetLoadError(asset, response.status);
  return response;
};

/** Stops waiting for a shared promise on abort; the promise itself keeps running. */
const abortable = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });

/** Caches the promise `load` returns; a rejected one is dropped so the next call tries again. */
export const cacheUntilRejected = <T>(load: () => Promise<T>): (() => Promise<T>) => {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    });
    return pending;
  };
};

export interface SceneOwner<Scene> {
  /** Creates the scene on first use; later calls share it. */
  get(): Promise<Scene>;
  /** The created scene, null before it exists and after `destroy`. */
  readonly current: Scene | null;
  /** Destroys the scene, and a scene still being created as soon as it arrives. */
  destroy(): void;
}

/** Owns a page's scene, so a scene created after the page is left is not kept running. */
export const ownScene = <Scene extends { destroy(): void }>(
  create: () => Promise<Scene>
): SceneOwner<Scene> => {
  let current: Scene | null = null;
  let destroyed = false;
  const gone = (): Error => new Error("The scene was destroyed");
  const get = cacheUntilRejected(async () => {
    if (destroyed) throw gone();
    const scene = await create();
    if (destroyed) {
      scene.destroy();
      throw gone();
    }
    current = scene;
    return scene;
  });
  return {
    get,
    get current() {
      return current;
    },
    destroy() {
      destroyed = true;
      current?.destroy();
      current = null;
    }
  };
};

/**
 * Loads a model while the scene it goes into is prepared. When either fails, the model load is
 * cancelled and a model that arrived anyway is destroyed, so the caller never loses one.
 */
export const loadModelForScene = async <Scene>(
  scene: Promise<Scene>,
  loadModel: (signal: AbortSignal) => Promise<{ model: ChibiSpineModel }>,
  signal: AbortSignal
): Promise<{ scene: Scene; model: ChibiSpineModel }> => {
  const controller = new AbortController();
  const forward = (): void => controller.abort(signal.reason);
  if (signal.aborted) forward();
  else signal.addEventListener("abort", forward, { once: true });
  const pendingModel = loadModel(controller.signal);
  try {
    const [readyScene, { model }] = await Promise.all([scene, pendingModel]);
    return { scene: readyScene, model };
  } catch (error) {
    controller.abort();
    pendingModel.then(
      ({ model }) => model.destroy(),
      () => {}
    );
    throw error;
  } finally {
    signal.removeEventListener("abort", forward);
  }
};

export const createChibiPlayer = (runtime: ChibiRuntimeFacade): ChibiPlayer => {
  // Each family shares one multi-megabyte skeleton; download it once per player.
  const skeletonBytesByUrl = new Map<string, Promise<Uint8Array>>();

  const loadSkeletonBytes = (url: string): Promise<Uint8Array> => {
    const cached = skeletonBytesByUrl.get(url);
    if (cached) return cached;

    // No abort signal: other loads of the same family share this download.
    const pending = fetchOk(runtime.fetchAsset, url, "skeleton")
      .then((response) => response.arrayBuffer())
      .then((buffer) => new Uint8Array(buffer));
    skeletonBytesByUrl.set(url, pending);
    pending.catch(() => {
      if (skeletonBytesByUrl.get(url) === pending) skeletonBytesByUrl.delete(url);
    });
    return pending;
  };

  const loadAtlasText = async (url: string, signal: AbortSignal): Promise<string> => {
    const response = await fetchOk(runtime.fetchAsset, url, "atlas", signal);
    const atlasText = await response.text();
    assertSingleKnownTexturePage(atlasText);
    return atlasText;
  };

  const loadModel: ChibiPlayer["loadModel"] = async (descriptor, signal) => {
    signal.throwIfAborted();

    const [spine, atlasText, skeletonBytes] = await Promise.all([
      abortable(runtime.loadSpine(), signal),
      loadAtlasText(descriptor.atlasUrl, signal),
      abortable(loadSkeletonBytes(descriptor.skeletonUrl), signal)
    ]);
    signal.throwIfAborted();

    const model = await spine.createModel({
      atlasText,
      textureUrl: descriptor.textureUrl,
      skeletonBytes
    });
    if (signal.aborted) {
      model.destroy();
      signal.throwIfAborted();
    }
    return { spine, model };
  };

  return {
    loadModel,
    async load(descriptor, host, signal) {
      const { spine, model } = await loadModel(descriptor, signal);

      let stage: ChibiStage | undefined;
      try {
        stage = spine.createStage(host);
        stage.show(model);
      } catch (error) {
        model.destroy();
        stage?.destroy();
        throw error;
      }
      const activeStage = stage;

      const animations = [...model.animationNames];
      let destroyed = false;

      return {
        descriptor,
        animations,
        setAnimation(name, options) {
          if (destroyed || !animations.includes(name)) return false;
          model.setAnimation(name, options?.loop ?? true);
          return true;
        },
        resize(width, height) {
          if (!destroyed) activeStage.resize(width, height);
        },
        destroy() {
          if (destroyed) return;
          destroyed = true;
          model.destroy();
          activeStage.destroy();
        }
      };
    }
  };
};
