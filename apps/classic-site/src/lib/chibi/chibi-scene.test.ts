import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChibiSpineModel } from "./chibi-player.js";
import { createChibiScene, supportedChibiRecordTypes } from "./chibi-scene.js";

type Callback = () => void;

/** The parts of Pixi the scene touches, with the ticker's callbacks kept for inspection. */
const createFakePixi = () => {
  const tickerCallbacks = new Set<Callback>();
  class Container {
    children: unknown[] = [];
    addChild(child: { parent?: unknown }): void {
      this.children.push(child);
      child.parent = this;
    }
    removeChild(): void {}
    removeChildren(): void {
      this.children = [];
    }
    setChildIndex(): void {}
    toLocal(point: unknown): unknown {
      return point;
    }
    getBounds() {
      return { x: 0, y: 0, width: 100, height: 100, pad: () => {} };
    }
  }
  class Application {
    view = document.createElement("canvas");
    screen = { width: 200, height: 200 };
    stage = Object.assign(new Container(), { on: () => {}, eventMode: "", hitArea: null });
    renderer = { resolution: 1, resize: () => {} };
    ticker: {
      deltaMS: number;
      add(callback: Callback): void;
      remove(callback: Callback): void;
    } | null = {
      deltaMS: 16,
      add: (callback) => tickerCallbacks.add(callback),
      remove: (callback) => tickerCallbacks.delete(callback)
    };
    render(): void {}
    destroy(): void {
      this.ticker = null;
    }
  }
  return {
    tickerCallbacks,
    pixi: { Application, Container, UPDATE_PRIORITY: { UTILITY: -50 } }
  };
};

const fakeSpine = () => ({
  position: { set: () => {} },
  scale: { set: () => {} },
  on: () => {},
  update: () => {},
  visible: true,
  state: { getCurrent: () => null }
});

const createScene = () => {
  const { pixi, tickerCallbacks } = createFakePixi();
  const spine = fakeSpine();
  const scene = createChibiScene(
    pixi as never,
    {} as never,
    () => spine as never,
    document.createElement("div")
  );
  scene.setModels([{ id: 1, model: {} as ChibiSpineModel }]);
  return { scene, tickerCallbacks, baseCallbacks: tickerCallbacks.size };
};

let trackStops = 0;
let recorderStart: () => void = () => {};

class FakeMediaRecorder {
  state = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start(): void {
    recorderStart();
    this.state = "recording";
  }
  stop(): void {
    this.state = "inactive";
    queueMicrotask(() => this.onstop?.());
  }
}

beforeEach(() => {
  trackStops = 0;
  recorderStart = () => {};
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    clearRect: () => {},
    drawImage: () => {}
  } as never);
  Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", {
    configurable: true,
    value: () => ({ getTracks: () => [{ stop: () => (trackStops += 1) }] })
  });
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
});

describe("chibi scene recording", () => {
  it("releases the stream and the frame copier when the recorder cannot start", async () => {
    recorderStart = () => {
      throw new Error("start");
    };
    const { scene, tickerCallbacks, baseCallbacks } = createScene();
    await expect(
      scene.record({ fps: 10, dimension: 100, length: 1, mimeType: "video/webm" })
    ).rejects.toThrow("start");
    expect(trackStops).toBe(1);
    expect(tickerCallbacks.size).toBe(baseCallbacks);
  });

  it("releases everything after a complete recording", async () => {
    vi.useFakeTimers();
    const { scene, tickerCallbacks, baseCallbacks } = createScene();
    const recording = scene.record({
      fps: 10,
      dimension: 100,
      length: 0.5,
      mimeType: "video/webm"
    });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(recording).resolves.toBeInstanceOf(Blob);
    expect(trackStops).toBe(1);
    expect(tickerCallbacks.size).toBe(baseCallbacks);
  });

  it("stops recording when the scene is destroyed", async () => {
    vi.useFakeTimers();
    const { scene } = createScene();
    const recording = scene.record({ fps: 10, dimension: 100, length: 5, mimeType: "video/webm" });
    const settled = recording.then(
      () => "resolved",
      () => "rejected"
    );
    scene.destroy();
    await vi.advanceTimersByTimeAsync(0);
    expect(await settled).toBe("rejected");
    expect(trackStops).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops recording when the caller aborts", async () => {
    vi.useFakeTimers();
    const { scene, tickerCallbacks, baseCallbacks } = createScene();
    const controller = new AbortController();
    const recording = scene.record({
      fps: 10,
      dimension: 100,
      length: 5,
      mimeType: "video/webm",
      signal: controller.signal
    });
    controller.abort();
    await expect(recording).rejects.toThrow(/abort/i);
    expect(trackStops).toBe(1);
    expect(tickerCallbacks.size).toBe(baseCallbacks);
    expect(vi.getTimerCount()).toBe(0);
  });
});

// A fuller stand-in for Pixi and Spine: containers keep their children, the stage and the models
// keep their pointer handlers, and the renderer records what it was asked for.
type Handler = (event: { global: { x: number; y: number } }) => void;

class FakeAttachmentTimeline {
  constructor(
    public slotIndex: number,
    public attachmentNames: (string | null)[]
  ) {}
}

interface FakeObject {
  x: number;
  y: number;
  parent: unknown;
  alpha: number;
  angle: number;
  visible: boolean;
  eventMode: string;
  cursor: string;
  scaled: [number, number];
  handlers: Map<string, Handler>;
  track: { trackTime: number; animation?: { duration: number } } | null;
  position: { set(x: number, y: number): void };
  scale: { set(x: number, y: number): void };
  on(name: string, handler: Handler): void;
  update: ReturnType<typeof vi.fn>;
  state: { setAnimation: ReturnType<typeof vi.fn>; getCurrent(): FakeObject["track"] };
  skeleton: {
    data: {
      findAnimation(name: string): object | null;
      findSlot(name: string): { index: number; attachmentName: string | null } | null;
      animations: { timelines: unknown[] }[];
    };
    findSlot(name: string): { setAttachment: ReturnType<typeof vi.fn> } | null;
    getAttachment: ReturnType<typeof vi.fn>;
  };
}

const createObject = (
  options: {
    animations?: string[];
    shadowSlot?: { index: number; attachmentName: string | null } | null;
    timelines?: unknown[];
    liveSlot?: { setAttachment: ReturnType<typeof vi.fn> } | null;
    duration?: number;
  } = {}
): FakeObject => {
  const object: FakeObject = {
    x: 0,
    y: 0,
    parent: null,
    alpha: 1,
    angle: 0,
    visible: true,
    eventMode: "",
    cursor: "",
    scaled: [0, 0],
    handlers: new Map(),
    track:
      options.duration === undefined
        ? null
        : { trackTime: 4, animation: { duration: options.duration } },
    position: {
      set(x, y) {
        object.x = x;
        object.y = y;
      }
    },
    scale: {
      set(x, y) {
        object.scaled = [x, y];
      }
    },
    on(name, handler) {
      object.handlers.set(name, handler);
    },
    update: vi.fn(),
    state: { setAnimation: vi.fn(), getCurrent: () => object.track },
    skeleton: {
      data: {
        findAnimation: (name) => ((options.animations ?? []).includes(name) ? {} : null),
        findSlot: (name) => (name === "shadow" ? (options.shadowSlot ?? null) : null),
        animations: [{ timelines: options.timelines ?? [] }]
      },
      findSlot: (name) => (name === "shadow" ? (options.liveSlot ?? null) : null),
      getAttachment: vi.fn(() => "shadow-attachment")
    }
  };
  return object;
};

const createRichPixi = (bounds = { x: 10, y: 20, width: 100, height: 50 }) => {
  const ticker = new Set<Callback>();
  const stageHandlers = new Map<string, Handler>();
  const instances: Application[] = [];
  const texture = { destroy: vi.fn() };
  const blob = new Blob(["png"], { type: "image/png" });
  const canvas = {
    toBlob: (resolve: (value: Blob | null) => void, type: string) =>
      resolve(type === "image/png" ? blob : null)
  };
  class Container {
    children: { parent?: unknown }[] = [];
    addChild(child: { parent?: unknown }): void {
      child.parent = this;
      this.children.push(child);
    }
    removeChild(child: { parent?: unknown }): void {
      this.children = this.children.filter((entry) => entry !== child);
      child.parent = null;
    }
    removeChildren(): void {
      this.children = [];
    }
    setChildIndex(child: { parent?: unknown }, index: number): void {
      this.children = this.children.filter((entry) => entry !== child);
      this.children.splice(index, 0, child);
    }
    toLocal(point: { x: number; y: number }) {
      return point;
    }
    getBounds() {
      return {
        ...bounds,
        pad(x: number, y: number) {
          this.x -= x;
          this.y -= y;
          this.width += 2 * x;
          this.height += 2 * y;
        }
      };
    }
  }
  class Application {
    view = document.createElement("canvas");
    screen = { width: 200, height: 100 };
    stage = Object.assign(new Container(), {
      on: (name: string, handler: Handler) => stageHandlers.set(name, handler),
      eventMode: "",
      hitArea: null as unknown
    });
    renderer = {
      resolution: 2,
      resize: vi.fn((width: number, height: number) => {
        this.screen.width = width;
        this.screen.height = height;
      }),
      generateTexture: vi.fn(() => texture),
      extract: { canvas: vi.fn(() => canvas) }
    };
    ticker = {
      deltaMS: 500,
      add: (callback: Callback) => ticker.add(callback),
      remove: (callback: Callback) => ticker.delete(callback)
    };
    render = vi.fn();
    destroy = vi.fn();
    constructor() {
      instances.push(this);
    }
  }
  return {
    pixi: { Application, Container, UPDATE_PRIORITY: { UTILITY: -50 } },
    instances,
    ticker,
    stageHandlers,
    texture,
    blob
  };
};

const richScene = (
  objects: FakeObject[],
  bounds?: { x: number; y: number; width: number; height: number }
) => {
  const fake = createRichPixi(bounds);
  const models = objects.map(() => ({}) as ChibiSpineModel);
  const resolve = vi.fn((model: ChibiSpineModel) => objects[models.indexOf(model)] as never);
  const host = document.createElement("div");
  const scene = createChibiScene(
    fake.pixi as never,
    { AttachmentTimeline: FakeAttachmentTimeline } as never,
    resolve,
    host
  );
  return { scene, models, resolve, host, app: fake.instances[0], ...fake };
};

const tick = (callbacks: Set<Callback>) => {
  for (const callback of callbacks) callback();
};

describe("chibi scene models", () => {
  it("puts the canvas in the host and adds models in the given order", () => {
    const first = createObject();
    const second = createObject();
    const { scene, models, host } = richScene([first, second]);
    expect(host.querySelector("canvas")).not.toBeNull();
    scene.setModels([
      { id: 2, model: models[1] },
      { id: 1, model: models[0] }
    ]);
    const root = first.parent as { children: unknown[] };
    expect(root.children).toEqual([second, first]);
    // Centred low on a 200x100 stage, sized so two fit across the shorter side.
    expect([first.x, first.y]).toEqual([100, 75]);
    expect(first.scaled).toEqual([0.0625, 0.0625]);
    expect(first.eventMode).toBe("static");
    expect(first.cursor).toBe("pointer");
  });

  it("keeps models it already has and removes the ones left out", () => {
    const first = createObject();
    const second = createObject();
    const { scene, models, resolve } = richScene([first, second]);
    scene.setModels([
      { id: 1, model: models[0] },
      { id: 2, model: models[1] }
    ]);
    const root = first.parent as { children: unknown[] };
    scene.setModels([{ id: 1, model: models[0] }]);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(root.children).toEqual([first]);
    expect(second.parent).toBeNull();
    expect(scene.setAnimation(2, "idle")).toBe(false);
  });

  it("refuses a model of another runtime", () => {
    const { scene } = richScene([]);
    expect(() => scene.setModels([{ id: 1, model: {} as ChibiSpineModel }])).toThrow(
      "another runtime"
    );
  });

  it("loops an animation the model has", () => {
    const object = createObject({ animations: ["walk"] });
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    expect(scene.setAnimation(1, "walk")).toBe(true);
    expect(object.state.setAnimation).toHaveBeenCalledWith(0, "walk", true);
    expect(scene.setAnimation(1, "fly")).toBe(false);
    expect(scene.setAnimation(9, "walk")).toBe(false);
  });

  it("scales, mirrors and rotates a model", () => {
    const object = createObject();
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.setTransform(1, { scale: 2, flip: true, rotation: 45 });
    expect(object.scaled).toEqual([-0.125, 0.125]);
    expect(object.angle).toBe(45);
    scene.setTransform(9, { scale: 5, flip: false, rotation: 0 });
    expect(object.scaled).toEqual([-0.125, 0.125]);
  });

  it("hides and shows a model", () => {
    const object = createObject();
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.setVisible(1, false);
    expect(object.visible).toBe(false);
    scene.setVisible(9, true);
    expect(object.visible).toBe(false);
  });

  it("advances every model by the ticker's time until destroyed", () => {
    const object = createObject();
    const { scene, models, ticker } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    tick(ticker);
    expect(object.update).toHaveBeenCalledWith(0.5);
    scene.destroy();
    tick(ticker);
    expect(object.update).toHaveBeenCalledTimes(1);
  });

  it("drags a model with the pointer and restores its opacity on release", () => {
    const object = createObject();
    const { scene, models, stageHandlers } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    stageHandlers.get("pointermove")?.({ global: { x: 0, y: 0 } });
    expect([object.x, object.y]).toEqual([100, 75]);

    object.handlers.get("pointerdown")?.({ global: { x: 110, y: 80 } });
    expect(object.alpha).toBe(0.8);
    stageHandlers.get("pointermove")?.({ global: { x: 60, y: 40 } });
    expect([object.x, object.y]).toEqual([50, 35]);
    stageHandlers.get("pointerupoutside")?.({ global: { x: 0, y: 0 } });
    expect(object.alpha).toBe(1);
    stageHandlers.get("pointermove")?.({ global: { x: 0, y: 0 } });
    expect([object.x, object.y]).toEqual([50, 35]);
    stageHandlers.get("pointerup")?.({ global: { x: 0, y: 0 } });
    expect(object.alpha).toBe(1);
  });

  it("keeps positions relative to the stage on resize and ignores an empty size", () => {
    const object = createObject();
    const { scene, models, app } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.resize(0, 300);
    expect([object.x, object.y]).toEqual([100, 75]);
    scene.resize(400, 400);
    expect([object.x, object.y]).toEqual([200, 300]);
    expect(object.scaled).toEqual([0.25, 0.25]);
    expect(app.renderer.resize).toHaveBeenCalledWith(400, 400);
  });
});

describe("chibi scene shadow", () => {
  const shadowSetup = (liveSlot: { setAttachment: ReturnType<typeof vi.fn> } | null) => {
    const shadowTimeline = new FakeAttachmentTimeline(3, ["shadow", "shadow"]);
    const otherSlotTimeline = new FakeAttachmentTimeline(1, ["arm"]);
    const notAttachment = { slotIndex: 3, attachmentNames: ["kept"] };
    const object = createObject({
      shadowSlot: { index: 3, attachmentName: "shadow" },
      timelines: [shadowTimeline, otherSlotTimeline, notAttachment],
      liveSlot
    });
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    return { scene, object, shadowTimeline, otherSlotTimeline, notAttachment };
  };

  it("clears the shadow's keys and its live attachment, then restores both", () => {
    const liveSlot = { setAttachment: vi.fn() };
    const { scene, object, shadowTimeline, otherSlotTimeline, notAttachment } =
      shadowSetup(liveSlot);
    scene.setShadow(1, false);
    expect(shadowTimeline.attachmentNames).toEqual([null, null]);
    expect(otherSlotTimeline.attachmentNames).toEqual(["arm"]);
    expect(notAttachment.attachmentNames).toEqual(["kept"]);
    expect(liveSlot.setAttachment).toHaveBeenLastCalledWith(null);

    scene.setShadow(1, true);
    expect(shadowTimeline.attachmentNames).toEqual(["shadow", "shadow"]);
    expect(object.skeleton.getAttachment).toHaveBeenCalledWith(3, "shadow");
    expect(liveSlot.setAttachment).toHaveBeenLastCalledWith("shadow-attachment");
  });

  it("restores the keys of a model without a live shadow slot", () => {
    const { scene, shadowTimeline } = shadowSetup(null);
    scene.setShadow(1, false);
    scene.setShadow(1, true);
    expect(shadowTimeline.attachmentNames).toEqual(["shadow", "shadow"]);
  });

  it("does nothing for a model without a shadow slot or an unknown id", () => {
    const object = createObject({ timelines: [new FakeAttachmentTimeline(0, ["x"])] });
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.setShadow(1, false);
    scene.setShadow(9, false);
    const [timeline] = object.skeleton.data.animations[0].timelines as FakeAttachmentTimeline[];
    expect(timeline.attachmentNames).toEqual(["x"]);
  });

  it("does not attach a shadow whose setup pose has none", () => {
    const liveSlot = { setAttachment: vi.fn() };
    const object = createObject({ shadowSlot: { index: 3, attachmentName: null }, liveSlot });
    const { scene, models } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.setShadow(1, true);
    expect(liveSlot.setAttachment).not.toHaveBeenCalled();
  });
});

describe("chibi scene screenshot", () => {
  it("renders the visible models, padded by 5, at three times the resolution", async () => {
    const object = createObject();
    const { scene, models, app, texture, blob } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    await expect(scene.screenshot()).resolves.toBe(blob);
    expect(app.renderer.generateTexture).toHaveBeenCalledWith(app.stage, {
      region: expect.objectContaining({ x: 5, y: 15, width: 110, height: 60 }),
      resolution: 3
    });
    expect(texture.destroy).toHaveBeenCalledWith(true);
  });

  it("has no screenshot when nothing shows", async () => {
    const object = createObject();
    const { scene, models } = richScene([object]);
    await expect(scene.screenshot()).resolves.toBeNull();
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.setVisible(1, false);
    await expect(scene.screenshot()).resolves.toBeNull();
  });

  it("has no screenshot when the models have no size", async () => {
    const object = createObject();
    const { scene, models } = richScene([object], { x: 0, y: 0, width: 0, height: 10 });
    scene.setModels([{ id: 1, model: models[0] }]);
    await expect(scene.screenshot()).resolves.toBeNull();
  });
});

describe("chibi scene recording output", () => {
  const recordingScene = (duration?: number) => {
    const object = createObject({ duration });
    const setup = richScene([object]);
    setup.scene.setModels([{ id: 1, model: setup.models[0] }]);
    return { ...setup, object };
  };

  it("refuses to record when nothing shows", async () => {
    const { scene } = richScene([]);
    await expect(
      scene.record({ fps: 10, dimension: 100, length: 1, mimeType: "video/webm" })
    ).rejects.toThrow("Nothing to record");
  });

  it("fails when the recording canvas has no 2D context", async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const { scene } = recordingScene();
    await expect(
      scene.record({ fps: 10, dimension: 100, length: 1, mimeType: "video/webm" })
    ).rejects.toThrow("Recording canvas is unavailable");
  });

  it("does not start when the caller aborted already", async () => {
    const capture = vi.fn();
    Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", {
      configurable: true,
      value: capture
    });
    const { scene } = recordingScene();
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));
    await expect(
      scene.record({
        fps: 10,
        dimension: 100,
        length: 1,
        mimeType: "video/webm",
        signal: controller.signal
      })
    ).rejects.toThrow("cancelled");
    expect(capture).not.toHaveBeenCalled();
  });

  it("records the longest animation from its start when no length is given", async () => {
    vi.useFakeTimers();
    const { scene, object } = recordingScene(2);
    const onProgress = vi.fn();
    const recording = scene.record({ fps: 10, dimension: 100, mimeType: "video/webm", onProgress });
    expect(object.track?.trackTime).toBe(0);
    await vi.advanceTimersByTimeAsync(2500);
    await recording;
    expect(onProgress).toHaveBeenLastCalledWith(2, 2);
  });

  it("records three seconds when no animation plays", async () => {
    vi.useFakeTimers();
    const { scene } = recordingScene();
    const onProgress = vi.fn();
    const recording = scene.record({ fps: 10, dimension: 100, mimeType: "video/webm", onProgress });
    await vi.advanceTimersByTimeAsync(3500);
    await recording;
    expect(onProgress).toHaveBeenLastCalledWith(3, 3);
  });

  it("copies each rendered frame of the padded region and keeps the recorded data", async () => {
    vi.useFakeTimers();
    const drawImage = vi.fn();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
      clearRect: () => {},
      drawImage
    } as never);
    class DataRecorder extends FakeMediaRecorder {
      constructor(
        _stream: unknown,
        public options: { mimeType: string }
      ) {
        super();
      }
      stop(): void {
        this.ondataavailable?.({ data: new Blob([]) });
        this.ondataavailable?.({ data: new Blob(["abc"]) });
        super.stop();
      }
    }
    vi.stubGlobal("MediaRecorder", DataRecorder);
    const { scene, ticker } = recordingScene();
    const recording = scene.record({ fps: 10, dimension: 100, length: 0.5, mimeType: "video/mp4" });
    tick(ticker);
    // The 100x50 models at (10, 20), padded by 10, on a 2x canvas, scaled to 100 wide.
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 20, 240, 140, 0, 0, 100, 58);
    await vi.advanceTimersByTimeAsync(1000);
    const blob = await recording;
    expect(blob.type).toBe("video/mp4");
    expect(blob.size).toBe(3);
  });

  it("still stops the tracks when the recorder fails to stop", async () => {
    vi.useFakeTimers();
    class StubbornRecorder extends FakeMediaRecorder {
      stop(): void {
        throw new Error("stuck");
      }
    }
    vi.stubGlobal("MediaRecorder", StubbornRecorder);
    const { scene } = recordingScene();
    const controller = new AbortController();
    const recording = scene.record({
      fps: 10,
      dimension: 100,
      length: 5,
      mimeType: "video/webm",
      signal: controller.signal
    });
    controller.abort(new Error("cancelled"));
    await expect(recording).rejects.toThrow("cancelled");
    expect(trackStops).toBe(1);
  });
});

describe("chibi scene frame capture", () => {
  const frameContext = () => {
    const context = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4)
      }))
    };
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(context as never);
    return context;
  };

  const captureScene = (duration?: number) => {
    const object = createObject({ duration });
    const setup = richScene([object]);
    setup.scene.setModels([{ id: 1, model: setup.models[0] }]);
    return { ...setup, object };
  };

  it("steps the models one frame at a time and hands over each frame's pixels", async () => {
    frameContext();
    const { scene, object, app, ticker } = captureScene();
    const onStart = vi.fn();
    const frames: [number, number, number][] = [];
    const size = await scene.captureFrames?.({
      fps: 4,
      dimension: 60,
      length: 1,
      onStart,
      onFrame: (rgba, index, total) => {
        // The live clock holds while frames are captured.
        tick(ticker);
        frames.push([rgba.length, index, total]);
      }
    });
    expect(size).toEqual({ width: 60, height: 35 });
    expect(onStart).toHaveBeenCalledWith(60, 35, 4);
    expect(frames).toEqual([
      [60 * 35 * 4, 0, 4],
      [60 * 35 * 4, 1, 4],
      [60 * 35 * 4, 2, 4],
      [60 * 35 * 4, 3, 4]
    ]);
    expect(object.update.mock.calls).toEqual([[0.25], [0.25], [0.25]]);
    expect(app.render).toHaveBeenCalledTimes(4);
    tick(ticker);
    expect(object.update).toHaveBeenLastCalledWith(0.5);
  });

  it("captures the longest animation from its start when no length is given", async () => {
    frameContext();
    const { scene, object } = captureScene(1.5);
    const onFrame = vi.fn();
    await scene.captureFrames?.({ fps: 2, dimension: 60, onFrame });
    expect(object.track?.trackTime).toBe(0);
    expect(onFrame).toHaveBeenCalledTimes(3);
  });

  it("takes the length from visible models only", async () => {
    frameContext();
    const hidden = createObject({ duration: 5 });
    const shown = createObject({ duration: 1 });
    const { scene, models } = richScene([hidden, shown]);
    scene.setModels([
      { id: 1, model: models[0] },
      { id: 2, model: models[1] }
    ]);
    scene.setVisible(1, false);
    const onFrame = vi.fn();
    await scene.captureFrames?.({ fps: 2, dimension: 60, onFrame });
    expect(onFrame).toHaveBeenCalledTimes(2);
  });

  it("captures three seconds when no animation plays", async () => {
    frameContext();
    const { scene } = captureScene();
    const onFrame = vi.fn();
    await scene.captureFrames?.({ fps: 1, dimension: 60, onFrame });
    expect(onFrame).toHaveBeenCalledTimes(3);
  });

  it("stops when the caller aborts and lets the clock run again", async () => {
    frameContext();
    const { scene, object, ticker } = captureScene();
    const controller = new AbortController();
    await expect(
      scene.captureFrames?.({
        fps: 4,
        dimension: 60,
        length: 1,
        signal: controller.signal,
        onFrame: (_rgba, index) => {
          if (index === 1) controller.abort(new Error("cancelled"));
        }
      })
    ).rejects.toThrow("cancelled");
    object.update.mockClear();
    tick(ticker);
    expect(object.update).toHaveBeenCalledWith(0.5);
  });

  it("stops and keeps the clock held when the scene is destroyed", async () => {
    frameContext();
    const { scene, object, ticker } = captureScene();
    await expect(
      scene.captureFrames?.({
        fps: 4,
        dimension: 60,
        length: 1,
        onFrame: () => scene.destroy()
      })
    ).rejects.toThrow();
    object.update.mockClear();
    tick(ticker);
    expect(object.update).not.toHaveBeenCalled();
  });

  it("refuses to capture when nothing shows or the canvas has no 2D context", async () => {
    const { scene: empty } = richScene([]);
    await expect(
      empty.captureFrames?.({ fps: 4, dimension: 60, onFrame: () => {} })
    ).rejects.toThrow("Nothing to record");
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const { scene } = captureScene();
    await expect(
      scene.captureFrames?.({ fps: 4, dimension: 60, onFrame: () => {} })
    ).rejects.toThrow("Recording canvas is unavailable");
  });
});

describe("chibi scene destroy", () => {
  it("removes the models and destroys the application with its canvas", () => {
    const object = createObject();
    const { scene, models, app } = richScene([object]);
    scene.setModels([{ id: 1, model: models[0] }]);
    scene.destroy();
    expect((app.stage.children[0] as { children: unknown[] }).children).toEqual([]);
    expect(app.destroy).toHaveBeenCalledWith(true);
    expect(scene.setAnimation(1, "idle")).toBe(false);
  });
});

describe("supportedChibiRecordTypes", () => {
  it("lists nothing without MediaRecorder", () => {
    vi.stubGlobal("MediaRecorder", undefined);
    expect(supportedChibiRecordTypes()).toEqual([]);
  });

  it("picks the first supported codec of each container", () => {
    const supported = new Set(["video/webm;codecs=vp8", "video/webm", "video/mp4"]);
    vi.stubGlobal("MediaRecorder", { isTypeSupported: (type: string) => supported.has(type) });
    expect(supportedChibiRecordTypes()).toEqual([
      { type: "webm", mimeType: "video/webm;codecs=vp8" },
      { type: "mp4", mimeType: "video/mp4" }
    ]);
  });
});
