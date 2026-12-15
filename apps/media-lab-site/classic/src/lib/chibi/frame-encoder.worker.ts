// Worker side of the Chibi image recorder: receives RGBA frames one at a time and encodes the
// chosen format off the main thread. Messages: start, frame (transferred buffer), finish.

import {
  createFrameSequenceEncoder,
  isWebp,
  type ChibiImageFormat,
  type FrameSequenceEncoder,
  type StillEncoder
} from "./frame-encoder.js";

type Request =
  | { kind: "start"; format: ChibiImageFormat; width: number; height: number; delayMs: number }
  | { kind: "frame"; buffer: ArrayBuffer }
  | { kind: "finish" };

const encodeStill: StillEncoder = async (rgba, width, height, type) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable in worker");
  context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  const blob = await canvas.convertToBlob(
    type === "image/webp" ? { type, quality: 0.9 } : { type }
  );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (type === "image/webp" && !isWebp(bytes)) throw new Error("This browser cannot encode WebP");
  return bytes;
};

let encoder: FrameSequenceEncoder | null = null;
let queue: Promise<void> = Promise.resolve();
let failed = false;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

// Reported at once: the main thread stops sending frames while it waits for progress.
const fail = (error: unknown): void => {
  failed = true;
  scope.postMessage({
    kind: "error",
    message: error instanceof Error ? error.message : "Encoding failed"
  });
};

scope.onmessage = (event) => {
  const request = event.data;
  if (request.kind === "start") {
    encoder = createFrameSequenceEncoder(
      request.format,
      request.width,
      request.height,
      request.delayMs,
      encodeStill
    );
    failed = false;
    queue = Promise.resolve();
    return;
  }
  if (request.kind === "frame") {
    const current = encoder;
    queue = queue.then(async () => {
      if (failed || !current) return;
      try {
        await current.addFrame(new Uint8ClampedArray(request.buffer));
        scope.postMessage({ kind: "progress" });
      } catch (error) {
        fail(error);
      }
    });
    return;
  }
  void queue.then(() => {
    if (failed) return;
    const current = encoder;
    encoder = null;
    if (!current) {
      fail(null);
      return;
    }
    try {
      const bytes = current.finish();
      scope.postMessage({ kind: "done", buffer: bytes.buffer }, [bytes.buffer]);
    } catch (error) {
      fail(error);
    }
  });
};
