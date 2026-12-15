// A copy of Reborn's default Live2D runtime facade plus a handle on the Pixi application and its
// model, for the toolbar tools Reborn's viewer has no command for: the screenshot and the Cubism
// parameter sliders.
import type { Ticker } from "pixi.js";
import {
  ensureCubismCore,
  type Live2dModelInstance,
  type Live2dPixiApplication,
  type Live2dRuntimeFacade
} from "#media-lab/lib/live2d/live2d-model-loader.js";

const DESTROY_OPTIONS = { children: true, texture: true, baseTexture: true } as const;

/** The parts of Cubism 4's core model the parameter controls use. */
interface Live2dCoreModel {
  _parameterIds?: readonly string[];
  getParameterMinimumValue(index: number): number;
  getParameterMaximumValue(index: number): number;
  getParameterValueById(id: string): number;
  setParameterValueById(id: string, value: number): void;
}

export interface L2dParameterInfo {
  id: string;
  min: number;
  max: number;
  value: number;
}

export interface L2dStageAccess {
  /** PNG data URL of the stage at `resolution` times its size; null with nothing shown. */
  snapshot(resolution: number): Promise<string | null>;
  getParameters(): L2dParameterInfo[];
  /** False when no model is shown or the value is not finite. */
  setParameter(id: string, value: number): boolean;
}

type PixiApp = import("pixi.js").Application;

const getDevicePixelRatio = (): number =>
  typeof window === "undefined" ? 1 : Math.max(1, window.devicePixelRatio || 1);

const coreModelOf = (model: Live2dModelInstance | null): Live2dCoreModel | null =>
  (model?.internalModel as { coreModel?: Live2dCoreModel } | undefined)?.coreModel ?? null;

export const readL2dParameters = (core: Live2dCoreModel | null): L2dParameterInfo[] => {
  const ids = core?._parameterIds;
  if (!core || !ids) return [];
  return ids.map((id, index) => ({
    id,
    min: core.getParameterMinimumValue(index),
    max: core.getParameterMaximumValue(index),
    value: core.getParameterValueById(id)
  }));
};

export const createL2dRuntime = (): { runtime: Live2dRuntimeFacade; stage: L2dStageAccess } => {
  let app: PixiApp | null = null;
  let shown: Live2dModelInstance | null = null;

  const runtime: Live2dRuntimeFacade = {
    loadPixi: async () => {
      const pixi = await import("pixi.js");
      return {
        createApplication: (host): Live2dPixiApplication => {
          pixi.extensions.add(pixi.TickerPlugin);
          const created = new pixi.Application({
            antialias: true,
            autoDensity: true,
            backgroundAlpha: 0,
            resolution: getDevicePixelRatio(),
            resizeTo: host,
            sharedTicker: false,
            autoStart: true,
            // The screenshot reads the canvas after the frame was drawn.
            preserveDrawingBuffer: true
          });
          const view = created.view as unknown as HTMLElement;
          host.appendChild(view);
          app = created;

          type PixiStageChild = Parameters<typeof created.stage.addChild>[0];
          const asStageChild = (model: Live2dModelInstance): PixiStageChild =>
            model as unknown as PixiStageChild;

          let destroyed = false;
          return {
            ticker: created.ticker,
            addModel: (model) => {
              created.stage.addChild(asStageChild(model));
              shown = model;
            },
            removeModel: (model) => {
              const displayObject = asStageChild(model);
              if (displayObject.parent === created.stage) displayObject.removeFromParent();
              if (shown === model) shown = null;
            },
            resize: (width, height) => created.renderer.resize(width, height),
            pause: () => created.stop(),
            resume: () => created.start(),
            destroy: () => {
              if (destroyed) return;
              destroyed = true;
              if (app === created) {
                app = null;
                shown = null;
              }
              try {
                created.destroy(true, DESTROY_OPTIONS);
              } finally {
                if (view.parentNode === host) view.remove();
              }
            }
          };
        }
      };
    },
    loadCubism4: async () => {
      await ensureCubismCore();
      const cubism4 = await import("@sekai-world/pixi-live2d-display-mulmotion/cubism4");
      cubism4.config.logLevel = cubism4.config.LOG_LEVEL_ERROR;
      cubism4.config.sound = false;
      return {
        forcePriority: cubism4.MotionPriority.FORCE,
        loadModel: async (settings, options: { ticker: Ticker }) =>
          (await cubism4.Live2DModel.from(settings, {
            autoUpdate: true,
            ticker: options.ticker,
            autoHitTest: false,
            autoFocus: false
          })) as unknown as Live2dModelInstance
      };
    },
    fetchSettings: async (url, signal) => {
      const response = await fetch(url, { signal });
      return {
        ok: response.ok,
        status: response.status,
        json: () => response.json() as Promise<unknown>
      };
    }
  };

  const stage: L2dStageAccess = {
    snapshot: async (resolution) => {
      const current = app;
      if (!current || !shown || !(resolution > 0)) return null;
      const texture = current.renderer.generateTexture(current.stage, { resolution });
      try {
        return await Promise.resolve(current.renderer.extract.base64(texture, "image/png"));
      } catch {
        return null;
      } finally {
        texture.destroy(true);
      }
    },
    getParameters: () => {
      try {
        return readL2dParameters(coreModelOf(shown));
      } catch {
        return [];
      }
    },
    setParameter: (id, value) => {
      const core = coreModelOf(shown);
      if (!core || !Number.isFinite(value)) return false;
      core.setParameterValueById(id, value);
      return true;
    }
  };

  return { runtime, stage };
};
