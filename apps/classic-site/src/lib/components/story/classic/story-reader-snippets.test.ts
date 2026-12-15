// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import StoryReaderSnippets from "./StoryReaderSnippets.svelte";

const labels = {
  fullScreenText: "Full Screen Text",
  telop: "Caption",
  changeBackground: "Background Change",
  showBackground: "Show Background Image",
  movie: "Movie",
  showMovie: "Play Movie",
  bgm: "Background Music",
  se: "Sound Effect",
  noSound: "No Sound",
  play: "Play",
  stop: "Stop",
  download: "Download"
};

describe("classic story reader snippets", () => {
  afterEach(() => cleanup());

  it("renders talk cards with name chip, text and a voice button", () => {
    render(StoryReaderSnippets, {
      rows: [
        { kind: "talk", name: "Ichika", body: "Hello", characterId: 1, voiceUrls: ["/v.mp3"] },
        { kind: "talk", name: "Mob", body: "Hi", voiceUrls: [] }
      ],
      labels
    });
    expect(screen.getByText("Ichika")).toBeTruthy();
    expect(screen.getByText("Hello")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Play" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/v.mp3");
  });

  it("labels the silent BGM track and offers no playback for it", () => {
    render(StoryReaderSnippets, {
      rows: [
        { kind: "bgm", name: "bgm00000", url: "/sound/scenario/bgm/bgm00000/bgm00000.mp3" },
        { kind: "se", name: "se1", urls: ["/se1.mp3"] }
      ],
      labels
    });
    expect(screen.getByText("No Sound")).toBeTruthy();
    expect(screen.getByText("Sound Effect")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Play" })).toHaveLength(1);
  });

  const extra = {
    seStop: "Stop sound effect",
    seLoop: "Looping sound effect",
    preview: {
      open: "Preview",
      title: "Background change",
      download: "Download image",
      openInNewWindow: "Open in new window",
      close: "Close"
    },
    bgm: {
      open: "Open player",
      title: "BGM",
      play: "Play",
      pause: "Pause",
      seek: "Seek",
      volume: "Volume",
      download: "Download audio",
      unavailable: "Audio unavailable",
      fetching: "Fetching audio…",
      ready: "Ready",
      failed: "Download failed",
      cancelled: "Download cancelled",
      cancel: "Close download",
      close: "Close"
    }
  };

  it("adds no Reborn extras without their labels", () => {
    render(StoryReaderSnippets, {
      rows: [
        { kind: "background", name: "bg1", imageUrl: "/bg1.webp" },
        { kind: "bgm", name: "bgm00012", url: "/bgm00012.mp3" }
      ],
      labels
    });
    expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open player" })).toBeNull();
  });

  it("labels SE stop cues without playback and marks looping cues", () => {
    render(StoryReaderSnippets, {
      rows: [
        { kind: "se", name: "se1", urls: ["/se1.mp3"], stop: true },
        { kind: "se", name: "se2", urls: ["/se2.mp3"], loop: true }
      ],
      labels,
      extra
    });
    expect(screen.getByText("Stop sound effect")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Looping sound effect" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Play" })).toHaveLength(1);
  });

  it("opens the background preview and the BGM player dialogs on demand", async () => {
    render(StoryReaderSnippets, {
      rows: [
        { kind: "background", name: "bg1", imageUrl: "/bg1.webp" },
        { kind: "bgm", name: "bgm00012", url: "/bgm00012.mp3" }
      ],
      labels,
      extra
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    expect(screen.getByRole("link", { name: "Download image" }).getAttribute("href")).toBe(
      "/bg1.webp"
    );
    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await fireEvent.click(screen.getByRole("button", { name: "Open player" }));
    await waitFor(() => expect(screen.getByText("BGM: bgm00012")).toBeTruthy());
  });

  it("shows a background only after the button is pressed", async () => {
    render(StoryReaderSnippets, {
      rows: [{ kind: "background", name: "bg1", imageUrl: "/bg1.webp" }],
      labels
    });
    expect(screen.queryByRole("img", { name: "bg1" })).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Show Background Image" }));
    expect(screen.getByRole("img", { name: "bg1" })).toBeTruthy();
  });
});
