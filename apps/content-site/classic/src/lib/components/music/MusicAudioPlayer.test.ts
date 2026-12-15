import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MusicAudioPlayer from "./MusicAudioPlayer.svelte";

const labels = {
  play: "Play",
  pause: "Pause",
  mute: "Mute",
  unmute: "Unmute",
  download: "Download",
  seek: "Seek",
  volume: "Volume",
  loadFailed: "Could not load"
};
const audio = (): HTMLAudioElement => document.querySelector("audio")!;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement
  ) {
    Object.defineProperty(this, "paused", { configurable: true, value: false });
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement
  ) {
    const wasPaused = this.paused;
    Object.defineProperty(this, "paused", { configurable: true, value: true });
    if (!wasPaused) this.dispatchEvent(new Event("pause"));
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("MusicAudioPlayer", () => {
  it("stops the audio when the skipped beginning changes during playback", async () => {
    const view = render(MusicAudioPlayer, { src: "/a.mp3", offset: 0, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(audio().paused).toBe(false);

    await view.rerender({ src: "/a.mp3", offset: 2, labels });

    expect(audio().paused).toBe(true);
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });
});
