// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AudioPlayButton from "./AudioPlayButton.svelte";

const labels = { play: "Play", stop: "Stop", download: "Download" };

class FakeAudio extends EventTarget {
  static created: FakeAudio[] = [];
  loop = false;
  paused = true;
  error = null;
  constructor(readonly src: string) {
    super();
    FakeAudio.created.push(this);
  }
  play(): Promise<void> {
    this.paused = false;
    this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
}

describe("classic audio play button", () => {
  beforeEach(() => {
    FakeAudio.created = [];
    vi.stubGlobal("Audio", FakeAudio);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("stops the playing sound and starts over when its candidates change", async () => {
    const { rerender } = render(AudioPlayButton, { urls: ["/a.mp3"], labels, loop: true });
    await fireEvent.click(screen.getByRole("button", { name: "Play" }));
    const first = FakeAudio.created[0]!;
    expect(first.paused).toBe(false);
    expect(first.loop).toBe(true);

    await rerender({ urls: ["/b.mp3"], labels, loop: true });
    expect(first.paused).toBe(true);
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/b.mp3");

    await fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(FakeAudio.created.at(-1)!.src).toBe("/b.mp3");
  });

  it("keeps playing when the same candidates arrive in a new array", async () => {
    const { rerender } = render(AudioPlayButton, { urls: ["/a.mp3"], labels });
    await fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await rerender({ urls: ["/a.mp3"], labels });
    expect(FakeAudio.created[0]!.paused).toBe(false);
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
  });
});
