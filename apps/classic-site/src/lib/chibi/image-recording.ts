// Main-thread side of the Chibi image recorder: steps the scene frame by frame and streams the
// frames to the encoder worker, a few at a time so memory stays bounded.

import type { ChibiScene } from "./chibi-player.js";
import { chibiImageMimeTypes, type ChibiImageFormat } from "./frame-encoder.js";

export type { ChibiImageFormat } from "./frame-encoder.js";

/** At most this many frames wait in the worker before capture pauses. */
const MAX_IN_FLIGHT = 4;

const canEncodeWebp = (): boolean => {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    return canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
};

/** Image formats this browser can record, in menu order. */
export const supportedChibiImageFormats = (): ChibiImageFormat[] => {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return [];
  return canEncodeWebp() ? ["webp", "gif", "png"] : ["gif", "png"];
};

export const chibiImageExtension = (format: ChibiImageFormat): string =>
  format === "png" ? "zip" : format;

export const recordChibiImages = async (
  scene: ChibiScene,
  format: ChibiImageFormat,
  options: {
    fps: number;
    dimension: number;
    length?: number;
    onProgress?: (done: number, total: number) => void;
    /** Aborting stops the capture and the encoder. */
    signal?: AbortSignal;
  }
): Promise<Blob> => {
  if (!scene.captureFrames) throw new Error("This scene cannot capture frames");
  options.signal?.throwIfAborted();
  const worker = new Worker(new URL("./frame-encoder.worker.ts", import.meta.url), {
    type: "module"
  });
  let encoded = 0;
  let total = 0;
  let wake: (() => void) | null = null;
  let failed = false;
  let failure: unknown;
  let resolveDone: (buffer: ArrayBuffer) => void = () => {};
  let rejectDone: (error: unknown) => void = () => {};
  const done = new Promise<ArrayBuffer>((resolve, reject) => {
    resolveDone = resolve;
    rejectDone = reject;
  });
  // The capture may fail first; the rejection is then thrown from there.
  done.catch(() => {});
  const fail = (error: unknown): void => {
    if (failed) return;
    failed = true;
    failure = error;
    rejectDone(error);
    wake?.();
  };
  const abort = (): void => fail(options.signal?.reason);
  options.signal?.addEventListener("abort", abort, { once: true });

  worker.onmessage = (
    event: MessageEvent<
      | { kind: "progress" }
      | { kind: "done"; buffer: ArrayBuffer }
      | { kind: "error"; message: string }
    >
  ) => {
    const message = event.data;
    if (message.kind === "progress") {
      encoded += 1;
      options.onProgress?.(encoded, total);
      wake?.();
    } else if (message.kind === "done") {
      resolveDone(message.buffer);
    } else {
      fail(new Error(message.message));
    }
  };
  worker.onerror = (event) => {
    fail(new Error(event.message || "Encoder worker failed"));
  };

  try {
    const delayMs = 1000 / options.fps;
    let sent = 0;
    await scene.captureFrames({
      fps: options.fps,
      dimension: options.dimension,
      length: options.length,
      signal: options.signal,
      onStart: (width, height, frameCount) => {
        total = frameCount;
        worker.postMessage({ kind: "start", format, width, height, delayMs });
      },
      onFrame: async (rgba) => {
        while (!failed && sent - encoded >= MAX_IN_FLIGHT) {
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
          wake = null;
        }
        if (failed) throw failure;
        const buffer = rgba.slice().buffer;
        worker.postMessage({ kind: "frame", buffer }, [buffer]);
        sent += 1;
      }
    });
    worker.postMessage({ kind: "finish" });
    const buffer = await done;
    return new Blob([buffer], { type: chibiImageMimeTypes[format] });
  } finally {
    options.signal?.removeEventListener("abort", abort);
    worker.terminate();
  }
};
