// Animated WebP muxer for the Chibi recorder: takes still WebP images (as the browser's own
// canvas encoder writes them) and wraps their image chunks in ANMF frames of one looping
// animation, per the WebP container specification.

const fourcc = (bytes: Uint8Array, offset: number): string =>
  String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

const u32 = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)) >>>
  0;

interface Chunk {
  id: string;
  /** The whole chunk, header and padding included. */
  raw: Uint8Array;
}

/** Top-level chunks of a RIFF WEBP file. */
export const readWebpChunks = (file: Uint8Array): Chunk[] => {
  if (file.length < 12 || fourcc(file, 0) !== "RIFF" || fourcc(file, 8) !== "WEBP") {
    throw new Error("Not a WebP image");
  }
  const chunks: Chunk[] = [];
  let offset = 12;
  while (offset + 8 <= file.length) {
    const id = fourcc(file, offset);
    const size = u32(file, offset + 4);
    const end = offset + 8 + size + (size & 1);
    if (end > file.length + 1) throw new Error("Truncated WebP chunk");
    chunks.push({ id, raw: file.subarray(offset, Math.min(end, file.length)) });
    offset = end;
  }
  return chunks;
};

/** The image chunks of a still WebP: optional ALPH plus VP8, or a single VP8L. */
export const frameImageChunks = (file: Uint8Array): Uint8Array[] => {
  const chunks = readWebpChunks(file).filter(
    (chunk) => chunk.id === "ALPH" || chunk.id === "VP8 " || chunk.id === "VP8L"
  );
  if (!chunks.some((chunk) => chunk.id === "VP8 " || chunk.id === "VP8L")) {
    throw new Error("WebP image has no bitstream");
  }
  return chunks.map((chunk) => chunk.raw);
};

const put24 = (target: Uint8Array, offset: number, value: number): void => {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >> 8) & 0xff;
  target[offset + 2] = (value >> 16) & 0xff;
};

const put32 = (target: Uint8Array, offset: number, value: number): void => {
  put24(target, offset, value);
  target[offset + 3] = (value >>> 24) & 0xff;
};

const header = (id: string, size: number): Uint8Array => {
  const bytes = new Uint8Array(8);
  for (let i = 0; i < 4; i += 1) bytes[i] = id.charCodeAt(i);
  put32(bytes, 4, size);
  return bytes;
};

export interface WebpFrame {
  /** A complete still WebP file of the animation's size. */
  webp: Uint8Array;
  durationMs: number;
}

/** A looping animated WebP with a transparent background, every frame full size. */
export const muxAnimatedWebp = (
  width: number,
  height: number,
  frames: readonly WebpFrame[]
): Uint8Array => {
  if (frames.length === 0) throw new Error("No frames");
  const parts: Uint8Array[] = [];

  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x10 | 0x02; // alpha, animation
  put24(vp8x, 4, width - 1);
  put24(vp8x, 7, height - 1);
  parts.push(header("VP8X", 10), vp8x);

  const anim = new Uint8Array(6); // background 0 (transparent), loop count 0 (forever)
  parts.push(header("ANIM", 6), anim);

  for (const frame of frames) {
    const image = frameImageChunks(frame.webp);
    const imageSize = image.reduce((sum, chunk) => sum + chunk.length, 0);
    const anmf = new Uint8Array(16);
    put24(anmf, 0, 0);
    put24(anmf, 3, 0);
    put24(anmf, 6, width - 1);
    put24(anmf, 9, height - 1);
    put24(anmf, 12, Math.max(1, Math.round(frame.durationMs)));
    anmf[15] = 0x02 | 0x01; // do not blend, dispose to background
    parts.push(header("ANMF", 16 + imageSize), anmf, ...image);
  }

  const bodySize = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(12 + bodySize);
  out.set(header("RIFF", 4 + bodySize), 0);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // "WEBP"
  let offset = 12;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};
