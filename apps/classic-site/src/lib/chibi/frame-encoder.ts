// Image recording formats built frame by frame, so a long recording never holds every raw frame
// at once. Still-image encoding is injected: the worker uses OffscreenCanvas.

import { createStoredZip, type ZipEntry } from "#classic/zip-store.js";
import { createGifEncoder } from "./gif-encoder.js";
import { muxAnimatedWebp, type WebpFrame } from "./webp-anim.js";

export type ChibiImageFormat = "gif" | "webp" | "png";

export const chibiImageMimeTypes: Record<ChibiImageFormat, string> = {
  gif: "image/gif",
  webp: "image/webp",
  png: "application/zip"
};

/** Encodes one RGBA frame as a still image of the given type. */
export type StillEncoder = (
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  type: "image/webp" | "image/png"
) => Promise<Uint8Array>;

export interface FrameSequenceEncoder {
  addFrame(rgba: Uint8ClampedArray): Promise<void>;
  finish(): Uint8Array;
}

export const createFrameSequenceEncoder = (
  format: ChibiImageFormat,
  width: number,
  height: number,
  delayMs: number,
  encodeStill: StillEncoder
): FrameSequenceEncoder => {
  if (format === "gif") {
    const gif = createGifEncoder(width, height);
    return {
      addFrame: async (rgba) => gif.addFrame(rgba, delayMs),
      finish: () => gif.finish()
    };
  }
  if (format === "webp") {
    const frames: WebpFrame[] = [];
    return {
      addFrame: async (rgba) => {
        const webp = await encodeStill(rgba, width, height, "image/webp");
        frames.push({ webp, durationMs: delayMs });
      },
      finish: () => muxAnimatedWebp(width, height, frames)
    };
  }
  const entries: ZipEntry[] = [];
  return {
    addFrame: async (rgba) => {
      const data = await encodeStill(rgba, width, height, "image/png");
      entries.push({ name: `frame_${String(entries.length).padStart(4, "0")}.png`, data });
    },
    finish: () => createStoredZip(entries)
  };
};

/** True when the bytes are a WebP file (browsers without a WebP encoder write PNG instead). */
export const isWebp = (bytes: Uint8Array): boolean =>
  bytes.length >= 12 &&
  String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
  String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
