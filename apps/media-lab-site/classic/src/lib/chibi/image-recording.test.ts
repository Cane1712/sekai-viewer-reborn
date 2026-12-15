import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChibiScene } from "./chibi-player.js";
import type { FrameSequenceEncoder } from "./frame-encoder.js";
import { recordChibiImages } from "./image-recording.js";

const encoder = vi.hoisted(() => ({
  current: null as FrameSequenceEncoder | null
}));

vi.mock("./frame-encoder.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame-encoder.js")>()),
  createFrameSequenceEncoder: () => encoder.current
}));

// The real worker module, run in this thread behind a Worker double.
const workerScope: {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown): void;
} = { onmessage: null, postMessage: () => {} };
const workers: FakeWorker[] = [];

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  terminated = false;

  constructor() {
    workers.push(this);
    workerScope.postMessage = (message) => {
      queueMicrotask(() => {
        if (!this.terminated) this.onmessage?.({ data: message });
      });
    };
  }

  postMessage(message: unknown): void {
    queueMicrotask(() => {
      if (!this.terminated) workerScope.onmessage?.({ data: message });
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

const sceneWithFrames = (count: number): ChibiScene =>
  ({
    captureFrames: async ({ onStart, onFrame }) => {
      onStart?.(1, 1, count);
      for (let index = 0; index < count; index += 1) {
        await onFrame(new Uint8ClampedArray(4), index, count);
      }
      return { width: 1, height: 1 };
    }
  }) as ChibiScene;

beforeEach(async () => {
  workers.length = 0;
  vi.stubGlobal("self", workerScope);
  vi.resetModules();
  await import("./frame-encoder.worker.js");
  vi.stubGlobal("Worker", FakeWorker);
  // The worker's address is not resolvable under the test runner, and the double ignores it.
  vi.stubGlobal(
    "URL",
    class {
      constructor(readonly href: string) {}
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recordChibiImages", () => {
  it("returns the encoded file and stops the worker", async () => {
    encoder.current = { addFrame: async () => {}, finish: () => new Uint8Array([1, 2, 3]) };
    const blob = await recordChibiImages(sceneWithFrames(6), "gif", { fps: 10, dimension: 10 });
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(workers[0]?.terminated).toBe(true);
  });

  it("fails as soon as a frame cannot be encoded, with more frames still to send", async () => {
    encoder.current = {
      addFrame: async () => {
        throw new Error("encode");
      },
      finish: () => new Uint8Array()
    };
    await expect(
      recordChibiImages(sceneWithFrames(10), "gif", { fps: 10, dimension: 10 })
    ).rejects.toThrow("encode");
    expect(workers[0]?.terminated).toBe(true);
  });

  it("fails when the file cannot be finished", async () => {
    encoder.current = {
      addFrame: async () => {},
      finish: () => {
        throw new Error("finish");
      }
    };
    await expect(
      recordChibiImages(sceneWithFrames(2), "gif", { fps: 10, dimension: 10 })
    ).rejects.toThrow("finish");
    expect(workers[0]?.terminated).toBe(true);
  });

  it("stops waiting for the encoder when aborted", async () => {
    encoder.current = { addFrame: () => new Promise(() => {}), finish: () => new Uint8Array() };
    const controller = new AbortController();
    const recording = recordChibiImages(sceneWithFrames(10), "gif", {
      fps: 10,
      dimension: 10,
      signal: controller.signal
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await expect(recording).rejects.toThrow(/abort/i);
    expect(workers[0]?.terminated).toBe(true);
  });
});
