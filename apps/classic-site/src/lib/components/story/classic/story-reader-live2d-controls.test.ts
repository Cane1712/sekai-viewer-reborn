// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (snapshot: { state: string }) => void;

const player = vi.hoisted(() => {
  const listeners: Listener[] = [];
  const session = {
    state: "loading",
    error: null,
    canGoBack: false,
    subscribe: (listener: Listener) => {
      listeners.push(listener);
      return () => {};
    },
    load: async () => {},
    retry: async () => {},
    nextStep: async () => {},
    prevStep: async () => {},
    restart: async () => {},
    dialogueLog: () => [{ speaker: "Ichika", text: "Hello", translatedText: null }],
    setUiVisible: (visible: boolean) => void visible,
    abort: () => {},
    setAutoplay: (enabled: boolean) => void enabled,
    setVolume: () => {},
    setTextAnimation: () => {},
    resize: () => {},
    destroy: () => {}
  };
  return {
    session,
    emit: (state: string) => {
      session.state = state;
      for (const listener of listeners) listener({ state });
    },
    reset: () => {
      listeners.length = 0;
      session.state = "loading";
      session.canGoBack = false;
    }
  };
});

vi.mock("#media-lab/lib/story/story-document-loader.js", () => ({
  loadStoryDocument: async () => ({ scenarioData: { ScenarioId: "event_01_01" } })
}));
vi.mock("#media-lab/lib/story/story-player-session.js", () => ({
  createStoryPlayerSession: () => player.session
}));

import StoryReaderLive2DContent from "./StoryReaderLive2DContent.svelte";

const labels = {
  loadReady: "Click to load",
  loadLoading: "Loading...",
  loadLoaded: "Loaded",
  fullScreen: "Full screen",
  pageFullScreen: "Fit to page",
  exitPageFullScreen: "Exit",
  showSettings: "Show settings",
  hideSettings: "Hide settings",
  autoPlay: "Auto play",
  textAnimation: "Text animation",
  showUI: "Show UI",
  showWarning: "Show warnings",
  bgmVolume: "BGM",
  voiceVolume: "Voice",
  seVolume: "SE",
  progressScenario: "Scenario",
  progressMedia: "Media",
  progressModelData: "Model data",
  progressModelAssets: "Model assets",
  progressModelMotion: "Motion",
  progressCanvas: "Canvas",
  storyEnded: "Story ended",
  next: "Next",
  loadFailed: "Failed",
  mediaMissing: "Missing",
  progressTranslation: "Translating",
  regenerateTranslation: "Regenerate",
  regeneratingTranslation: "Regenerating",
  translationNotConfigured: "Not configured",
  translationTimedOut: "Timed out",
  noScenarioData: "No data"
};

const controls = {
  restart: "Restart",
  previous: "Previous line",
  next: "Next line",
  autoplay: "Autoplay",
  textLog: "Text log",
  textLogClose: "Close text log",
  textLogEmpty: "No lines yet.",
  hideInterface: "Hide interface",
  showInterface: "Show interface"
};

const documentReference = { identity: { region: "en" } } as never;

const loadStory = async (): Promise<void> => {
  await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Loaded" })).toBeTruthy());
};

describe("Live2D player control row", () => {
  beforeEach(() => {
    player.reset();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is absent without control labels", () => {
    render(StoryReaderLive2DContent, { documentReference, labels });
    expect(document.querySelector("[data-player-controls]")).toBeNull();
  });

  it("keeps every control disabled before the story loads", () => {
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    for (const name of Object.values(controls).filter(
      (label) => !["Close text log", "No lines yet.", "Show interface"].includes(label)
    )) {
      expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("enables rewinding only once the session can go back", async () => {
    const restart = vi.spyOn(player.session, "restart");
    const prevStep = vi.spyOn(player.session, "prevStep");
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    await loadStory();
    player.emit("ready");
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Next line" }) as HTMLButtonElement).disabled
      ).toBe(false)
    );
    expect((screen.getByRole("button", { name: "Restart" }) as HTMLButtonElement).disabled).toBe(
      true
    );
    player.session.canGoBack = true;
    player.emit("ready");
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Restart" }) as HTMLButtonElement).disabled).toBe(
        false
      )
    );
    await fireEvent.click(screen.getByRole("button", { name: "Restart" }));
    await fireEvent.click(screen.getByRole("button", { name: "Previous line" }));
    expect(restart).toHaveBeenCalledOnce();
    expect(prevStep).toHaveBeenCalledOnce();
  });

  it("finishes the running line before rewinding", async () => {
    const abort = vi.spyOn(player.session, "abort");
    const prevStep = vi.spyOn(player.session, "prevStep");
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    await loadStory();
    player.session.canGoBack = true;
    player.emit("playing");
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Previous line" }) as HTMLButtonElement).disabled
      ).toBe(false)
    );
    await fireEvent.click(screen.getByRole("button", { name: "Previous line" }));
    expect(abort).toHaveBeenCalledOnce();
    expect(prevStep).not.toHaveBeenCalled();
    player.emit("ready");
    expect(prevStep).toHaveBeenCalledOnce();
  });

  it("aborts a running step on next and disables next once finished", async () => {
    const abort = vi.spyOn(player.session, "abort");
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    await loadStory();
    player.emit("playing");
    await fireEvent.click(screen.getByRole("button", { name: "Next line" }));
    expect(abort).toHaveBeenCalledOnce();
    player.emit("finished");
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Next line" }) as HTMLButtonElement).disabled
      ).toBe(true)
    );
  });

  it("keeps AUTO and the interface toggle in step with the settings checkboxes", async () => {
    const setAutoplay = vi.spyOn(player.session, "setAutoplay");
    const setUiVisible = vi.spyOn(player.session, "setUiVisible");
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    await loadStory();
    player.emit("ready");
    await fireEvent.click(screen.getByRole("button", { name: "Show settings" }));
    const auto = screen.getByRole("button", { name: "Autoplay" });
    await fireEvent.click(auto);
    expect(auto.getAttribute("aria-pressed")).toBe("true");
    expect(
      (screen.getByRole("checkbox", { name: "Auto play", hidden: true }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(setAutoplay).toHaveBeenLastCalledWith(true);

    await fireEvent.click(screen.getByRole("button", { name: "Hide interface" }));
    expect(
      (screen.getByRole("checkbox", { name: "Show UI", hidden: true }) as HTMLInputElement).checked
    ).toBe(false);
    expect(setUiVisible).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Show interface" })).toBeTruthy();

    await fireEvent.click(screen.getByRole("checkbox", { name: "Auto play", hidden: true }));
    expect(auto.getAttribute("aria-pressed")).toBe("false");
  });

  it("opens and closes the text log with the lines reached so far", async () => {
    render(StoryReaderLive2DContent, { documentReference, labels, controls });
    await loadStory();
    player.emit("ready");
    await fireEvent.click(screen.getByRole("button", { name: "Text log" }));
    await waitFor(() => expect(screen.getByText("Hello")).toBeTruthy());
    expect(screen.getByText("Ichika")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Close text log" }));
    expect(document.querySelector("[data-story-text-log]")).toBeNull();
  });
});
