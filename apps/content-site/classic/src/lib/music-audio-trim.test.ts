import { describe, expect, it } from "vitest";
import {
  formatPlaybackTime,
  formatPlayerClock,
  trimAudioStart,
  trimMp3Start,
  trimTaggedAudioStart,
  trimWavStart
} from "./music-audio-trim";

// MPEG 1 Layer III, 128 kbps, 44.1 kHz, no padding: 417 bytes, 1152 / 44100 s per frame.
const FRAME_LENGTH = 417;
const frame = (marker: number): Uint8Array => {
  const bytes = new Uint8Array(FRAME_LENGTH);
  bytes.set([0xff, 0xfb, 0x90, 0x00]);
  bytes[4] = marker;
  return bytes;
};
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

const wav = (sampleRate: number, samples: number[]): Uint8Array => {
  const dataSize = samples.length * 2;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) =>
    [...text].forEach((char, index) => (bytes[offset + index] = char.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataSize, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return bytes;
};

describe("trimMp3Start", () => {
  it("drops whole frames up to the first boundary at or after the cut, and the ID3 tag", () => {
    const id3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 2, 0xaa, 0xbb]);
    const source = concat(id3, frame(1), frame(2), frame(3), frame(4));
    const perFrame = 1152 / 44100;
    const trimmed = trimMp3Start(source, perFrame * 1.5);
    expect(trimmed?.length).toBe(FRAME_LENGTH * 2);
    expect(trimmed?.[4]).toBe(3);
  });

  it("returns null for a file shorter than the cut or without frames", () => {
    expect(trimMp3Start(frame(1), 10)).toBeNull();
    expect(trimMp3Start(new Uint8Array(32), 1)).toBeNull();
  });
});

describe("trimWavStart", () => {
  it("cuts whole sample frames and rewrites both sizes", () => {
    const trimmed = trimWavStart(wav(4, [1, 2, 3, 4, 5, 6]), 0.5);
    expect(trimmed).not.toBeNull();
    const view = new DataView(trimmed!.buffer);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getUint32(4, true)).toBe(trimmed!.length - 8);
    expect(view.getInt16(44, true)).toBe(3);
  });

  it("refuses anything that is not RIFF WAVE", () => {
    expect(trimWavStart(new Uint8Array(64), 1)).toBeNull();
  });
});

describe("trimTaggedAudioStart", () => {
  it("keeps the MP3's ID3v2 tag in front of the frames it keeps", () => {
    const id3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 2, 0xaa, 0xbb]);
    const source = concat(id3, frame(1), frame(2), frame(3));
    const { bytes, trimmed } = trimTaggedAudioStart(source, "mp3", (1152 / 44100) * 0.5);
    expect(trimmed).toBe(true);
    expect(bytes.length).toBe(id3.length + FRAME_LENGTH * 2);
    expect([...bytes.subarray(0, id3.length)]).toEqual([...id3]);
    expect(bytes[id3.length + 4]).toBe(2);
  });

  it("keeps the WAV chunks after the samples and rewrites the RIFF size", () => {
    const list = new Uint8Array([0x4c, 0x49, 0x53, 0x54, 4, 0, 0, 0, 1, 2, 3, 4]);
    const source = concat(wav(4, [1, 2, 3, 4, 5, 6]), list);
    new DataView(source.buffer).setUint32(4, source.length - 8, true);
    const { bytes, trimmed } = trimTaggedAudioStart(source, "wav", 0.5);
    expect(trimmed).toBe(true);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(44, true)).toBe(3);
    expect([...bytes.subarray(-list.length)]).toEqual([...list]);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
  });

  it("leaves FLAC and a zero cut unchanged", () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(trimTaggedAudioStart(bytes, "flac", 3)).toEqual({ bytes, trimmed: false });
    expect(trimTaggedAudioStart(bytes, "mp3", 0)).toEqual({ bytes, trimmed: false });
  });
});

describe("trimAudioStart", () => {
  it("leaves FLAC and unreadable files unchanged", () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(trimAudioStart(bytes, "flac", 3)).toEqual({ bytes, trimmed: false });
    expect(trimAudioStart(bytes, "mp3", 3)).toEqual({ bytes, trimmed: false });
  });
});

describe("time formats", () => {
  it("formats classic's playback time and player clock", () => {
    expect(formatPlaybackTime(123.44)).toBe("123.4s (2m 3.4s)");
    expect(formatPlaybackTime(42)).toBe("42s (42s)");
    expect(formatPlayerClock(83.9)).toBe("01:23");
    expect(formatPlayerClock(Number.NaN)).toBe("00:00");
  });
});
