import { describe, expect, it } from "vitest";
import { createFrameSequenceEncoder, isWebp } from "./frame-encoder.js";
import { createGifEncoder, lzwEncode, quantizeFrame } from "./gif-encoder.js";
import { frameImageChunks, muxAnimatedWebp, readWebpChunks } from "./webp-anim.js";

/** Reference GIF LZW decoder (spec behaviour) for round trips. */
const lzwDecode = (data: Uint8Array, minCodeSize: number, pixelCount: number): number[] => {
  const bytes: number[] = [];
  let p = 0;
  while (data[p] !== 0) {
    const size = data[p];
    for (let i = 1; i <= size; i += 1) bytes.push(data[p + i]);
    p += size + 1;
  }
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let codeSize = minCodeSize + 1;
  let table: number[][] = [];
  const reset = (): void => {
    table = [];
    for (let i = 0; i < clear; i += 1) table[i] = [i];
    table[clear] = [];
    table[end] = [];
    codeSize = minCodeSize + 1;
  };
  reset();
  const out: number[] = [];
  let bit = 0;
  let previous: number[] | null = null;
  while (out.length <= pixelCount) {
    let code = 0;
    for (let i = 0; i < codeSize; i += 1, bit += 1) {
      code |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i;
    }
    if (code === clear) {
      reset();
      previous = null;
      continue;
    }
    if (code === end) break;
    let entry: number[];
    if (code < table.length) entry = table[code];
    else if (previous) entry = [...previous, previous[0]];
    else throw new Error("bad code");
    out.push(...entry);
    if (previous && table.length < 4096) table.push([...previous, entry[0]]);
    if (table.length === 1 << codeSize && codeSize < 12) codeSize += 1;
    previous = entry;
  }
  return out;
};

describe("GIF encoder", () => {
  it("LZW round-trips long and repetitive inputs across code-size changes", () => {
    const random = new Uint8Array(20000);
    let seed = 7;
    for (let i = 0; i < random.length; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      random[i] = i % 3 === 0 ? (seed >> 16) & 0xff : i & 0x0f;
    }
    expect(lzwDecode(lzwEncode(random, 8), 8, random.length)).toEqual([...random]);
    const flat = new Uint8Array(5000).fill(3);
    expect(lzwDecode(lzwEncode(flat, 8), 8, flat.length)).toEqual([...flat]);
  });

  it("keeps transparency at index 0 and maps colours to their palette entries", () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0]);
    const { palette, indices } = quantizeFrame(rgba, 3);
    expect(indices[2]).toBe(0);
    expect([...palette.subarray(indices[0] * 3, indices[0] * 3 + 3)]).toEqual([255, 0, 0]);
    expect([...palette.subarray(indices[1] * 3, indices[1] * 3 + 3)]).toEqual([0, 0, 255]);
  });

  it("writes a looping GIF89a with one image per frame", () => {
    const gif = createGifEncoder(2, 1);
    gif.addFrame(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]), 100);
    gif.addFrame(new Uint8ClampedArray([1, 2, 3, 0, 4, 5, 6, 255]), 100);
    const bytes = gif.finish();
    expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe("GIF89a");
    expect(bytes.at(-1)).toBe(0x3b);
    expect(new TextDecoder().decode(bytes).includes("NETSCAPE2.0")).toBe(true);
    expect(bytes.filter((byte, i) => byte === 0x21 && bytes[i + 1] === 0xf9).length).toBe(2);
  });
});

const chunk = (id: string, payload: number[]): number[] => {
  const size = payload.length;
  const bytes = [...id].map((c) => c.charCodeAt(0));
  bytes.push(size & 0xff, (size >> 8) & 0xff, 0, 0, ...payload);
  if (size & 1) bytes.push(0);
  return bytes;
};

const stillWebp = (body: number[]): Uint8Array => {
  const size = 4 + body.length;
  return new Uint8Array([
    ..."RIFF".split("").map((c) => c.charCodeAt(0)),
    size & 0xff,
    (size >> 8) & 0xff,
    0,
    0,
    ..."WEBP".split("").map((c) => c.charCodeAt(0)),
    ...body
  ]);
};

describe("animated WebP muxer", () => {
  it("wraps each still's image chunks in an ANMF frame", () => {
    const a = stillWebp([
      ...chunk("VP8X", new Array(10).fill(0)),
      ...chunk("ALPH", [1, 2, 3]),
      ...chunk("VP8 ", [4, 5])
    ]);
    const b = stillWebp(chunk("VP8L", [6, 7, 8, 9]));
    expect(frameImageChunks(a).length).toBe(2);
    const animation = muxAnimatedWebp(3, 2, [
      { webp: a, durationMs: 100 },
      { webp: b, durationMs: 100 }
    ]);
    expect(isWebp(animation)).toBe(true);
    const chunks = readWebpChunks(animation);
    expect(chunks.map((c) => c.id)).toEqual(["VP8X", "ANIM", "ANMF", "ANMF"]);
    expect(chunks[0].raw[8] & 0x02).toBe(0x02);
    const riffSize = animation[4] | (animation[5] << 8) | (animation[6] << 16);
    expect(riffSize + 8).toBe(animation.length);
    // ANMF payload: 16 header bytes then ALPH (12, odd size padded) and VP8 (10).
    expect(chunks[2].raw.length).toBe(8 + 16 + 12 + 10);
  });

  it("rejects input that is not WebP", () => {
    expect(() => readWebpChunks(new Uint8Array([137, 80, 78, 71]))).toThrow(/WebP/);
  });
});

describe("frame sequence encoder", () => {
  it("zips a PNG sequence with numbered frames", async () => {
    const encoder = createFrameSequenceEncoder(
      "png",
      1,
      1,
      100,
      async () => new Uint8Array([1, 2])
    );
    await encoder.addFrame(new Uint8ClampedArray(4));
    await encoder.addFrame(new Uint8ClampedArray(4));
    const zip = new TextDecoder().decode(encoder.finish());
    expect(zip.includes("frame_0000.png")).toBe(true);
    expect(zip.includes("frame_0001.png")).toBe(true);
  });
});
