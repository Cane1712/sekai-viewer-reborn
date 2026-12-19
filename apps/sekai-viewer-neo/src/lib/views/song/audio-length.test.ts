// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioLength } from "./audio-length.js";

class FakeAudio extends EventTarget {
  static instances: FakeAudio[] = [];
  preload = "";
  duration = Number.NaN;
  src = "";
  load = vi.fn();
  removeAttribute = vi.fn();
  constructor() {
    super();
    FakeAudio.instances.push(this);
  }
}

const last = (): FakeAudio => FakeAudio.instances[FakeAudio.instances.length - 1];
let counter = 0;
/** A unique source per test: lengths are remembered per source for the page's life. */
const source = (): string => `/audio/${counter++}.mp3`;

beforeEach(() => {
  FakeAudio.instances = [];
  vi.stubGlobal("Audio", FakeAudio);
});

afterEach(() => vi.unstubAllGlobals());

describe("audioLength", () => {
  it("reads only the metadata and resolves the duration", async () => {
    const src = source();
    const promise = audioLength(src, new AbortController().signal);
    const audio = last();
    expect(audio.preload).toBe("metadata");
    expect(audio.src).toBe(src);
    audio.duration = 212.5;
    audio.dispatchEvent(new Event("loadedmetadata"));
    await expect(promise).resolves.toBe(212.5);
    expect(audio.removeAttribute).toHaveBeenCalledWith("src");
    expect(audio.load).toHaveBeenCalled();
  });

  it("remembers a length without creating another audio element", async () => {
    const src = source();
    const first = audioLength(src, new AbortController().signal);
    last().duration = 90;
    last().dispatchEvent(new Event("loadedmetadata"));
    await first;
    const count = FakeAudio.instances.length;
    await expect(audioLength(src, new AbortController().signal)).resolves.toBe(90);
    expect(FakeAudio.instances).toHaveLength(count);
  });

  it("resolves null for a non-finite duration", async () => {
    const promise = audioLength(source(), new AbortController().signal);
    last().duration = Number.POSITIVE_INFINITY;
    last().dispatchEvent(new Event("loadedmetadata"));
    await expect(promise).resolves.toBeNull();
  });

  it("resolves null on an error and remembers it", async () => {
    const src = source();
    const promise = audioLength(src, new AbortController().signal);
    last().dispatchEvent(new Event("error"));
    await expect(promise).resolves.toBeNull();
    const count = FakeAudio.instances.length;
    await expect(audioLength(src, new AbortController().signal)).resolves.toBeNull();
    expect(FakeAudio.instances).toHaveLength(count);
  });

  it("resolves null on abort without remembering, and ignores later events", async () => {
    const src = source();
    const controller = new AbortController();
    const promise = audioLength(src, controller.signal);
    const audio = last();
    controller.abort();
    await expect(promise).resolves.toBeNull();
    audio.duration = 10;
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.load).toHaveBeenCalledTimes(1);

    const retry = audioLength(src, new AbortController().signal);
    expect(FakeAudio.instances.at(-1)).not.toBe(audio);
    last().duration = 33;
    last().dispatchEvent(new Event("loadedmetadata"));
    await expect(retry).resolves.toBe(33);
  });
});
