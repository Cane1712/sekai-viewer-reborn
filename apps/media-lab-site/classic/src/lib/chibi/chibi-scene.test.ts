import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChibiSpineModel } from "./chibi-player.js";
import { createChibiScene } from "./chibi-scene.js";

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
