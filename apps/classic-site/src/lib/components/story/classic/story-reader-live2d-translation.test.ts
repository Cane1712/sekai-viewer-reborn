// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { translateScenario as TranslateScenario } from "#classic/story/llm-translation.js";

type Translate = typeof TranslateScenario;

const mocks = vi.hoisted(() => {
  let release: () => void = () => {};
  let started: () => void = () => {};
  const session = {
    state: "loading",
    error: null,
    canGoBack: false,
    subscribe: () => () => {},
    load: async () => {},
    nextStep: async () => {},
    setUiVisible: () => {},
    setVolume: () => {},
    setAutoplay: () => {},
    setTextAnimation: () => {},
    resize: () => {},
    destroy: () => {}
  };
  return {
    session,
    createStoryPlayerSession: vi.fn((options: unknown) => (void options, session)),
    // The translation module's first import waits for `releaseImport`.
    importGate: new Promise<void>((resolve) => (release = resolve)),
    importStarted: new Promise<void>((resolve) => (started = resolve)),
    releaseImport: () => release(),
    markImportStarted: () => started(),
    translateScenario: vi.fn<Translate>(),
    actualTranslateScenario: null as Translate | null
  };
});

vi.mock("#classic/i18n/text.svelte.js", () => ({
  getClassicText: () => ({ t: (key: string) => key })
}));
vi.mock("#media-lab/lib/story/story-document-loader.js", () => ({
  loadStoryDocument: async () => ({
    scenarioData: {
      ScenarioId: "event_01_01",
      Snippets: [{ Action: 1, ReferenceIndex: 0 }],
      TalkData: [{ Body: "おはよう" }]
    }
  })
}));
vi.mock("#media-lab/lib/story/story-player-session.js", () => ({
  createStoryPlayerSession: mocks.createStoryPlayerSession
}));
vi.mock("#classic/story/llm-translation.js", async (importOriginal) => {
  mocks.markImportStarted();
  await mocks.importGate;
  const actual = await importOriginal<typeof import("#classic/story/llm-translation.js")>();
  mocks.actualTranslateScenario = actual.translateScenario;
  mocks.translateScenario.mockImplementation(actual.translateScenario);
  return { ...actual, translateScenario: mocks.translateScenario };
});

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
  translationTimedOut: "Translation timed out",
  noScenarioData: "No data"
};

const documentReference = { identity: { region: "jp" } } as never;
const CANARY = "sk-canary-0123456789";

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("Live2D reader translation", () => {
  beforeEach(() => {
    mocks.createStoryPlayerSession.mockClear();
    mocks.translateScenario.mockReset();
    if (mocks.actualTranslateScenario) {
      mocks.translateScenario.mockImplementation(mocks.actualTranslateScenario);
    }
    localStorage.setItem(
      "settings",
      JSON.stringify({
        enableLlmTranslation: true,
        llmTranslationProvider: "openai-compatible",
        llmConfigVersion: 1,
        llmConfigs: {
          "openai-compatible": {
            model: "",
            apiKey: CANARY,
            endpoint: "https://llm.example.test/v1"
          }
        }
      })
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
  });
  afterEach(async () => {
    cleanup();
    const { clearCachedTranslations, translationCacheKey } =
      await import("#classic/story/llm-translation.js");
    const { readLlmTranslationSettings } = await import("#classic/story/llm-settings.js");
    clearCachedTranslations(translationCacheKey("event_01_01", readLlmTranslationSettings()));
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Runs first: only the first import of the translation module waits at the gate.
  it("sends nothing when the visitor leaves while the translation module loads", async () => {
    render(StoryReaderLive2DContent, { documentReference, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
    await mocks.importStarted;
    cleanup();
    mocks.releaseImport();
    await flush();
    expect(mocks.translateScenario).not.toHaveBeenCalled();
    expect(mocks.createStoryPlayerSession).not.toHaveBeenCalled();
  });

  it("hands the player a resolver that shows the translation above the original", async () => {
    mocks.translateScenario.mockResolvedValueOnce({
      translations: new Map([["talk_0", "Morning"]]),
      complete: true
    });
    render(StoryReaderLive2DContent, { documentReference, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
    await waitFor(() => expect(mocks.createStoryPlayerSession).toHaveBeenCalledOnce());
    const [options] = mocks.createStoryPlayerSession.mock.calls[0] as unknown as [
      { textResolver: { resolve: (key: string, original: string) => unknown } }
    ];
    expect(options.textResolver.resolve("talk_0", "おはよう")).toEqual({
      displayText: "おはよう",
      translatedText: "Morning"
    });
  });

  it("keeps nothing from a regeneration that finishes after the visitor left", async () => {
    const { getCachedTranslations, translationCacheKey } =
      await import("#classic/story/llm-translation.js");
    const { readLlmTranslationSettings } = await import("#classic/story/llm-settings.js");
    const key = translationCacheKey("event_01_01", readLlmTranslationSettings());
    let finish: (value: Awaited<ReturnType<Translate>>) => void = () => {};
    mocks.translateScenario
      .mockResolvedValueOnce({ translations: new Map([["talk_0", "First"]]), complete: true })
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    render(StoryReaderLive2DContent, { documentReference, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Loaded" })).toBeTruthy());
    await fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(mocks.translateScenario).toHaveBeenCalledTimes(2));
    cleanup();
    finish({ translations: new Map([["talk_0", "Late"]]), complete: true });
    await flush();
    expect(getCachedTranslations(key)).toBeUndefined();
  });

  it("plays untranslated and says so when the provider does not answer in time", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mocks.translateScenario.mockImplementationOnce(
      (_scenario, _settings, options) =>
        new Promise((_resolve, reject) =>
          options?.signal?.addEventListener("abort", () => reject(options.signal?.reason))
        )
    );
    render(StoryReaderLive2DContent, { documentReference, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
    await vi.waitFor(() => expect(mocks.translateScenario).toHaveBeenCalledOnce());
    expect(mocks.createStoryPlayerSession).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    await vi.waitFor(() => expect(mocks.createStoryPlayerSession).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(screen.getByText("Translation timed out")).toBeTruthy());
  });

  it("keeps a key echoed by the provider out of the console and the page", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: `Incorrect API key: ${CANARY}` } }), {
          status: 401
        })
    );
    vi.stubGlobal("fetch", fetchMock);
    const logged: unknown[] = [];
    for (const method of ["log", "info", "warn", "error"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args));
    }
    render(StoryReaderLive2DContent, { documentReference, labels });
    await fireEvent.click(screen.getByRole("button", { name: "Click to load" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Loaded" })).toBeTruthy());
    await fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(document.body.textContent).toContain("(401)"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const seen = JSON.stringify(logged, (_key, value: unknown) =>
      value instanceof Error ? `${value.name}: ${value.message}` : value
    );
    expect(seen).not.toContain(CANARY);
    expect(document.body.textContent).not.toContain(CANARY);
  });
});
