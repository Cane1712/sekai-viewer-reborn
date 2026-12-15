// Reborn's chibi player, plus the multi-model scene and capture interfaces and the helpers that
// load models into one scene.
import type { ChibiSpineModel } from "#media-lab/lib/chibi/chibi-player.js";

export {
  ChibiAssetLoadError,
  createChibiModelLoader,
  type ChibiSpineModel
} from "#media-lab/lib/chibi/chibi-player.js";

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
