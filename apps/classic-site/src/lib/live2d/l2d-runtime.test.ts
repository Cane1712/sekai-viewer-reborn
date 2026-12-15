import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Live2dModelInstance } from "#media-lab/lib/live2d/live2d-model-loader.js";

// Pixi and the Cubism adapter need WebGL; these stand-ins record what the runtime asks of them.
const pixi = vi.hoisted(() => {
  class Stage {
    children: { parent: unknown; removeFromParent(): void }[] = [];
    addChild(child: { parent: unknown }) {
      child.parent = this;
      this.children.push(child as Stage["children"][number]);
    }
  }
  class Application {
    static created: Application[] = [];
    options: Record<string, unknown>;
    view = document.createElement("canvas");
    stage = new Stage();
    ticker = { name: "ticker" };
    destroyError: Error | null = null;
    texture = { destroy: () => {} };
    renderer = {
      resize: (() => {}) as (width: number, height: number) => void,
      generateTexture: (() => this.texture) as (...args: unknown[]) => {
        destroy(all: boolean): void;
      },
      extract: { base64: (() => "data:image/png;base64,AA==") as (...args: unknown[]) => unknown }
    };
    stop = () => {};
    start = () => {};
    destroyed: unknown[] | null = null;
    constructor(options: Record<string, unknown>) {
      this.options = options;
      Application.created.push(this);
    }
    destroy(...args: unknown[]) {
      this.destroyed = args;
      if (this.destroyError) throw this.destroyError;
    }
  }
  return {
    Application,
    TickerPlugin: { name: "TickerPlugin" },
    extensions: { add: (() => {}) as (extension: unknown) => void }
  };
});

const cubism = vi.hoisted(() => ({
  config: { logLevel: 0, LOG_LEVEL_ERROR: 3, sound: true },
  MotionPriority: { FORCE: 3 },
  Live2DModel: { from: (async () => ({ model: true })) as (...args: unknown[]) => Promise<unknown> }
}));

const ensureCubismCore = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("pixi.js", () => pixi);
vi.mock("@sekai-world/pixi-live2d-display-mulmotion/cubism4", () => cubism);
vi.mock("#media-lab/lib/live2d/live2d-model-loader.js", () => ({ ensureCubismCore }));

const { createL2dRuntime, readL2dParameters } = await import("./l2d-runtime.js");

type FakeApp = InstanceType<typeof pixi.Application>;

const coreModel = (ids?: string[]) => {
  const values = new Map<string, number>([["ParamAngleX", 5]]);
  return {
    _parameterIds: ids,
    getParameterMinimumValue: (index: number) => -30 - index,
    getParameterMaximumValue: (index: number) => 30 + index,
    getParameterValueById: (id: string) => values.get(id) ?? 0,
    setParameterValueById: vi.fn((id: string, value: number) => values.set(id, value))
  };
};

const fakeModel = (core: unknown = coreModel(["ParamAngleX"])) =>
  ({
    parent: null,
    internalModel: { coreModel: core },
    removeFromParent() {
      const stage = (this as { parent: { children: unknown[] } | null }).parent;
      if (stage) stage.children = stage.children.filter((child) => child !== this);
      (this as { parent: unknown }).parent = null;
    }
  }) as unknown as Live2dModelInstance;

const openApplication = async () => {
  const { runtime, stage } = createL2dRuntime();
  const host = document.createElement("div");
  const pixiRuntime = await runtime.loadPixi();
  const application = pixiRuntime.createApplication(host);
  const app = pixi.Application.created.at(-1) as FakeApp;
  return { runtime, stage, host, application, app };
};

beforeEach(() => {
  pixi.Application.created = [];
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("readL2dParameters", () => {
  it("lists each parameter's range and current value", () => {
    expect(readL2dParameters(coreModel(["ParamAngleX", "ParamEyeOpen"]))).toEqual([
      { id: "ParamAngleX", min: -30, max: 30, value: 5 },
      { id: "ParamEyeOpen", min: -31, max: 31, value: 0 }
    ]);
  });

  it("lists nothing without a model or parameter ids", () => {
    expect(readL2dParameters(null)).toEqual([]);
    expect(readL2dParameters(coreModel())).toEqual([]);
  });
});

describe("createL2dRuntime application", () => {
  it("creates a transparent, self-ticking application sized to the host", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const addExtension = vi.spyOn(pixi.extensions, "add");
    const { host, application, app } = await openApplication();
    expect(addExtension).toHaveBeenCalledWith(pixi.TickerPlugin);
    expect(app.options).toEqual({
      antialias: true,
      autoDensity: true,
      backgroundAlpha: 0,
      resolution: 2,
      resizeTo: host,
      sharedTicker: false,
      autoStart: true,
      preserveDrawingBuffer: true
    });
    expect(host.firstChild).toBe(app.view);
    expect(application.ticker).toBe(app.ticker);
  });

  it("uses a resolution of at least one", async () => {
    vi.stubGlobal("devicePixelRatio", 0);
    const { app } = await openApplication();
    expect(app.options.resolution).toBe(1);
  });

  it("passes resize, pause and resume on to Pixi", async () => {
    const { application, app } = await openApplication();
    const resize = vi.spyOn(app.renderer, "resize");
    const stop = vi.spyOn(app, "stop");
    const start = vi.spyOn(app, "start");
    application.resize(300, 200);
    application.pause();
    application.resume();
    expect(resize).toHaveBeenCalledWith(300, 200);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("adds and removes models on the stage", async () => {
    const { stage, application, app } = await openApplication();
    const model = fakeModel();
    application.addModel(model);
    expect(app.stage.children).toEqual([model]);
    expect(stage.getParameters()).toHaveLength(1);
    application.removeModel(model);
    expect(app.stage.children).toEqual([]);
    expect(stage.getParameters()).toEqual([]);
  });

  it("keeps the shown model when another one is removed", async () => {
    const { stage, application } = await openApplication();
    const shown = fakeModel();
    const other = fakeModel();
    application.addModel(shown);
    application.removeModel(other);
    expect(stage.getParameters()).toHaveLength(1);
  });

  it("destroys the application and its canvas once", async () => {
    const { stage, host, application, app } = await openApplication();
    application.addModel(fakeModel());
    application.destroy();
    application.destroy();
    expect(app.destroyed).toEqual([true, { children: true, texture: true, baseTexture: true }]);
    expect(host.firstChild).toBeNull();
    expect(stage.getParameters()).toEqual([]);
  });

  it("removes the canvas even when Pixi fails to destroy", async () => {
    const { host, application, app } = await openApplication();
    app.destroyError = new Error("lost context");
    expect(() => application.destroy()).toThrow("lost context");
    expect(host.firstChild).toBeNull();
  });

  it("keeps a newer application's model when an older one is destroyed", async () => {
    const { runtime, stage } = createL2dRuntime();
    const pixiRuntime = await runtime.loadPixi();
    const older = pixiRuntime.createApplication(document.createElement("div"));
    const newer = pixiRuntime.createApplication(document.createElement("div"));
    newer.addModel(fakeModel());
    older.destroy();
    expect(stage.getParameters()).toHaveLength(1);
  });

  it("leaves a canvas the page already moved elsewhere", async () => {
    const { application, app } = await openApplication();
    const elsewhere = document.createElement("section");
    elsewhere.appendChild(app.view);
    application.destroy();
    expect(elsewhere.firstChild).toBe(app.view);
  });
});

describe("createL2dRuntime Cubism and settings", () => {
  it("loads the Cubism core, quietens the adapter and loads models on the given ticker", async () => {
    const from = vi.spyOn(cubism.Live2DModel, "from");
    const { runtime } = createL2dRuntime();
    const cubism4 = await runtime.loadCubism4();
    expect(ensureCubismCore).toHaveBeenCalledTimes(1);
    expect(cubism.config).toMatchObject({ logLevel: 3, sound: false });
    expect(cubism4.forcePriority).toBe(3);
    const ticker = { name: "ticker" } as never;
    await expect(cubism4.loadModel({ Version: 3 }, { ticker })).resolves.toEqual({ model: true });
    expect(from).toHaveBeenCalledWith(
      { Version: 3 },
      { autoUpdate: true, ticker, autoHitTest: false, autoFocus: false }
    );
  });

  it("fetches the model settings with the caller's signal", async () => {
    const fetchMock = vi.fn(async () => new Response('{"Version":3}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { runtime } = createL2dRuntime();
    const signal = new AbortController().signal;
    const response = await runtime.fetchSettings("/model.model3.json", signal);
    expect(fetchMock).toHaveBeenCalledWith("/model.model3.json", { signal });
    expect(response.ok).toBe(true);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ Version: 3 });
  });
});

describe("createL2dRuntime stage access", () => {
  it("snapshots the stage as a PNG and releases the texture", async () => {
    const { stage, application, app } = await openApplication();
    application.addModel(fakeModel());
    const generate = vi.spyOn(app.renderer, "generateTexture");
    const base64 = vi.spyOn(app.renderer.extract, "base64");
    const release = vi.spyOn(app.texture, "destroy");
    await expect(stage.snapshot(2)).resolves.toBe("data:image/png;base64,AA==");
    expect(generate).toHaveBeenCalledWith(app.stage, { resolution: 2 });
    expect(base64).toHaveBeenCalledWith(app.texture, "image/png");
    expect(release).toHaveBeenCalledWith(true);
  });

  it("has no snapshot without an application, a model or a positive resolution", async () => {
    const { stage: bare } = createL2dRuntime();
    await expect(bare.snapshot(1)).resolves.toBeNull();
    const { stage, application } = await openApplication();
    await expect(stage.snapshot(1)).resolves.toBeNull();
    application.addModel(fakeModel());
    await expect(stage.snapshot(0)).resolves.toBeNull();
    await expect(stage.snapshot(Number.NaN)).resolves.toBeNull();
  });

  it("has no snapshot when extraction fails, and still releases the texture", async () => {
    const { stage, application, app } = await openApplication();
    application.addModel(fakeModel());
    vi.spyOn(app.renderer.extract, "base64").mockRejectedValue(new Error("context lost"));
    const release = vi.spyOn(app.texture, "destroy");
    await expect(stage.snapshot(1)).resolves.toBeNull();
    expect(release).toHaveBeenCalledWith(true);
  });

  it("lists no parameters when the model cannot be read", async () => {
    const { stage, application } = await openApplication();
    const broken = coreModel(["ParamAngleX"]);
    broken.getParameterMinimumValue = () => {
      throw new Error("released");
    };
    application.addModel(fakeModel(broken));
    expect(stage.getParameters()).toEqual([]);
  });

  it("sets a finite parameter value on the shown model", async () => {
    const { stage, application } = await openApplication();
    const core = coreModel(["ParamAngleX"]);
    application.addModel(fakeModel(core));
    expect(stage.setParameter("ParamAngleX", 12)).toBe(true);
    expect(core.setParameterValueById).toHaveBeenCalledWith("ParamAngleX", 12);
    expect(stage.getParameters()[0]?.value).toBe(12);
    expect(stage.setParameter("ParamAngleX", Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("sets nothing without a shown model or a core model", async () => {
    const { stage, application } = await openApplication();
    expect(stage.setParameter("ParamAngleX", 1)).toBe(false);
    application.addModel(fakeModel(null));
    expect(stage.setParameter("ParamAngleX", 1)).toBe(false);
  });
});
