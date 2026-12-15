// "Skip beginning silence": every song file starts with `fillerSec` seconds of silence. These
// helpers cut it from MP3 (whole frames, ending on the first frame boundary at or after
// `seconds`) and WAV (whole sample frames). FLAC is not cut.

const MPEG1_LAYER3_KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG2_LAYER3_KBPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, readonly number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000] // MPEG 2.5
};

/** Length of an ID3v2 tag at the start of the file (0 when there is none). */
const id3v2Length = (bytes: Uint8Array): number => {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return 0;
  const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7);
  const total = size | (bytes[9] & 0x7f);
  const footer = (bytes[5] & 0x10) !== 0 ? 10 : 0;
  return 10 + total + footer;
};

type Mp3Frame = { length: number; seconds: number };

/** The Layer III frame starting at `offset`, or null when no valid header is there. */
const readMp3Frame = (bytes: Uint8Array, offset: number): Mp3Frame | null => {
  if (offset + 4 > bytes.length) return null;
  if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) return null;
  const version = (bytes[offset + 1] >> 3) & 0x03;
  const layer = (bytes[offset + 1] >> 1) & 0x03;
  if (version === 1 || layer !== 1) return null;
  const bitrateIndex = (bytes[offset + 2] >> 4) & 0x0f;
  const rateIndex = (bytes[offset + 2] >> 2) & 0x03;
  if (bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
  const padding = (bytes[offset + 2] >> 1) & 0x01;
  const sampleRate = SAMPLE_RATES[version][rateIndex];
  const mpeg1 = version === 3;
  const kbps = (mpeg1 ? MPEG1_LAYER3_KBPS : MPEG2_LAYER3_KBPS)[bitrateIndex];
  const length = Math.floor(((mpeg1 ? 144 : 72) * kbps * 1000) / sampleRate) + padding;
  if (length < 4) return null;
  // Every frame counts as 1152 samples, as the original trimmer counts them.
  return { length, seconds: 1152 / sampleRate };
};

/**
 * The MP3 without its first `seconds` (and without a leading ID3v2 tag, which the caller
 * writes again), or null when the file is shorter or not a Layer III stream.
 */
export const trimMp3Start = (source: Uint8Array, seconds: number): Uint8Array | null => {
  if (!(seconds > 0)) return source;
  let offset = id3v2Length(source);
  // Skip anything before the first frame header.
  while (offset < source.length && !readMp3Frame(source, offset)) offset += 1;
  let elapsed = 0;
  while (elapsed < seconds) {
    const frame = readMp3Frame(source, offset);
    if (!frame) return null;
    elapsed += frame.seconds;
    offset += frame.length;
  }
  return offset < source.length ? source.slice(offset) : null;
};

const readAscii = (bytes: Uint8Array, offset: number): string =>
  String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

/**
 * The WAV without its first `seconds` of samples, or null when it is not a PCM RIFF file the
 * helper understands.
 */
export const trimWavStart = (source: Uint8Array, seconds: number): Uint8Array | null => {
  if (!(seconds > 0)) return source;
  if (source.length < 12 || readAscii(source, 0) !== "RIFF" || readAscii(source, 8) !== "WAVE") {
    return null;
  }
  const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
  let offset = 12;
  let sampleRate = 0;
  let blockAlign = 0;
  while (offset + 8 <= source.length) {
    const id = readAscii(source, offset);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt " && offset + 8 + 16 <= source.length) {
      sampleRate = view.getUint32(offset + 12, true);
      blockAlign = view.getUint16(offset + 20, true);
    }
    if (id === "data") {
      if (!sampleRate || !blockAlign) return null;
      const dataStart = offset + 8;
      const dataSize = Math.min(size, source.length - dataStart);
      const cut = Math.min(Math.round(seconds * sampleRate) * blockAlign, dataSize);
      const kept = dataSize - cut;
      const result = new Uint8Array(dataStart + kept);
      result.set(source.subarray(0, dataStart), 0);
      result.set(source.subarray(dataStart + cut, dataStart + dataSize), dataStart);
      const out = new DataView(result.buffer);
      out.setUint32(4, result.length - 8, true);
      out.setUint32(offset + 4, kept, true);
      return result;
    }
    offset += 8 + size + (size % 2);
  }
  return null;
};

/** The audio with its leading silence cut for the formats that support it, else unchanged. */
export const trimAudioStart = (
  source: Uint8Array,
  format: string,
  seconds: number
): { bytes: Uint8Array; trimmed: boolean } => {
  const trimmed =
    format === "mp3"
      ? trimMp3Start(source, seconds)
      : format === "wav"
        ? trimWavStart(source, seconds)
        : null;
  return trimmed
    ? { bytes: trimmed, trimmed: trimmed !== source }
    : { bytes: source, trimmed: false };
};

const concatBytes = (...parts: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

/** The WAV's `data` chunk: where its header starts and how many sample bytes it holds. */
const findWavData = (source: Uint8Array): { offset: number; size: number } | null => {
  if (source.length < 12 || readAscii(source, 0) !== "RIFF" || readAscii(source, 8) !== "WAVE") {
    return null;
  }
  const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
  let offset = 12;
  while (offset + 8 <= source.length) {
    const size = view.getUint32(offset + 4, true);
    if (readAscii(source, offset) === "data") {
      return { offset, size: Math.min(size, source.length - offset - 8) };
    }
    offset += 8 + size + (size % 2);
  }
  return null;
};

/**
 * `trimAudioStart` for a file that already carries its tags, as the download endpoint returns
 * it: the MP3 keeps its leading ID3v2 tag, the WAV keeps the chunks after its samples
 * (where the tags are written). Unchanged when the format or file is not one it can cut.
 */
export const trimTaggedAudioStart = (
  source: Uint8Array,
  format: string,
  seconds: number
): { bytes: Uint8Array; trimmed: boolean } => {
  if (!(seconds > 0)) return { bytes: source, trimmed: false };
  if (format === "mp3") {
    const frames = trimMp3Start(source, seconds);
    if (!frames) return { bytes: source, trimmed: false };
    return { bytes: concatBytes(source.subarray(0, id3v2Length(source)), frames), trimmed: true };
  }
  if (format === "wav") {
    const data = findWavData(source);
    const head = trimWavStart(source, seconds);
    if (!data || !head) return { bytes: source, trimmed: false };
    const dataEnd = data.offset + 8 + data.size + (data.size % 2);
    const kept = head.length - (data.offset + 8);
    const tail = source.subarray(Math.min(dataEnd, source.length));
    if (tail.length === 0) return { bytes: head, trimmed: true };
    const result = concatBytes(head, kept % 2 === 1 ? new Uint8Array(1) : new Uint8Array(0), tail);
    new DataView(result.buffer).setUint32(4, result.length - 8, true);
    return { bytes: result, trimmed: true };
  }
  return { bytes: source, trimmed: false };
};

/** "123.4s (2m 3.4s)", the actual playback time. */
export const formatPlaybackTime = (seconds: number): string => {
  const round = (value: number): string => String(Math.round(value * 10) / 10);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${round(seconds)}s (${minutes > 0 ? `${minutes}m ` : ""}${round(rest)}s)`;
};

/** mm:ss, the player clock. */
export const formatPlayerClock = (seconds: number): string => {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe - minutes * 60);
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};
