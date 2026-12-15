<!-- Playback is Reborn's player through `#media-lab/lib/story/story-player-session`. -->
<script lang="ts">
  import { isConsoleOnlyStoryWarning } from "#classic/story/story-player-warnings.js";
  import LlmSettingsPanel from "#classic/components/story/classic/LlmSettingsPanel.svelte";
  import Icon from "@iconify/svelte";
  import { onMount, type Component } from "svelte";
  import type { StoryDialogueLine } from "@platform/live2d-story-player";
  import {
    Checkbox,
    Collapse,
    getSnackbars,
    Tooltip,
    type SnackbarQueue
  } from "@platform/ui-classic";
  import type {
    StoryDocument,
    StoryDocumentReference
  } from "#media-lab/lib/live2d/story-document.js";
  import {
    hasLlmApiKey,
    readLlmTranslationSettings,
    type LlmTranslationSettings
  } from "#classic/story/llm-settings.js";
  import type { ScenarioTranslations } from "#classic/story/llm-translation.js";
  import type {
    StoryPlayerSession,
    StoryPlayerSessionState
  } from "#media-lab/lib/story/story-player-session.js";
  import {
    classifyStoryLoadFailure,
    type StoryLoadFailureKind
  } from "#media-lab/lib/story/story-load-failure.js";

  interface Props {
    documentReference: StoryDocumentReference;
    labels: {
      loadReady: string;
      loadLoading: string;
      loadLoaded: string;
      fullScreen: string;
      pageFullScreen: string;
      exitPageFullScreen: string;
      showSettings: string;
      hideSettings: string;
      autoPlay: string;
      textAnimation: string;
      showUI: string;
      showWarning: string;
      bgmVolume: string;
      voiceVolume: string;
      seVolume: string;
      progressScenario: string;
      progressMedia: string;
      progressModelData: string;
      progressModelAssets: string;
      progressModelMotion: string;
      progressCanvas: string;
      storyEnded: string;
      next: string;
      loadFailed: string;
      mediaMissing: string;
      progressTranslation: string;
      regenerateTranslation: string;
      regeneratingTranslation: string;
      translationNotConfigured: string;
      translationTimedOut: string;
      noScenarioData: string;
    };
    controls?: {
      restart: string;
      previous: string;
      next: string;
      autoplay: string;
      textLog: string;
      textLogClose: string;
      textLogEmpty: string;
      hideInterface: string;
      showInterface: string;
      reload?: string;
      /** The hint on a portrait touch screen. */
      rotateToPlay?: string;
    };
  }

  let { documentReference, labels, controls }: Props = $props();

  // Volumes in percent.
  let settings = $state({
    voiceVolume: 80,
    seVolume: 80,
    bgmVolume: 30,
    autoplay: false,
    textAnimation: true,
    showWarning: true,
    showUI: true
  });
  let showSettings = $state(false);
  let loadStatus = $state<"ready" | "loading" | "loaded">("ready");
  let loadProgress = $state(0);
  let progressText = $state("");
  let failure = $state<StoryLoadFailureKind | null>(null);
  let isPageFullscreen = $state(false);
  let playerState = $state<StoryPlayerSessionState>("loading");
  let selectableChoices = $state<string[] | null>(null);
  let inlineWarnings = $state<string[]>([]);

  let stageContainer: HTMLDivElement | undefined = $state();
  let stageHost: HTMLDivElement | undefined = $state();
  let session: StoryPlayerSession | null = $state.raw(null);
  let canClick = true;
  // The session's rewind flag is a plain getter; it is read again on every snapshot.
  let canGoBack = $state(false);

  // Loaded on first use; not needed for the first paint.
  type TextLog = Component<{
    lines: StoryDialogueLine[];
    labels: { textLog: string; textLogClose: string; textLogEmpty: string };
    onclose: () => void;
  }>;
  let TextLogComponent = $state<TextLog | null>(null);
  let logOpen = $state(false);
  let logLines = $state.raw<StoryDialogueLine[]>([]);
  const toggleLog = async (): Promise<void> => {
    if (logOpen) {
      logOpen = false;
      return;
    }
    TextLogComponent ??= (await import("./StoryTextLog.svelte")).default as TextLog;
    logLines = session?.dialogueLog() ?? [];
    logOpen = true;
  };

  // LLM translation (JP stories only) uses the visitor's own provider settings from
  // localStorage; the key goes from this browser to that provider only.
  let llm = $state<LlmTranslationSettings | null>(null);
  const TRANSLATION_DEADLINE_MS = 120_000;
  let regenerating = $state(false);
  let loadedDocument: StoryDocument | null = null;
  let translations: ScenarioTranslations | null = null;
  const translationOffered = $derived(
    documentReference.identity.region === "jp" && llm?.enableLlmTranslation === true
  );
  const textResolver = {
    resolve: (key: string, original: string) => {
      const translated = llm?.enableLlmTranslation ? (translations?.get(key) ?? null) : null;
      if (!translated) return { displayText: original, translatedText: null };
      return llm?.showOriginalText
        ? { displayText: original, translatedText: translated }
        : { displayText: translated, translatedText: null };
    }
  };

  const showError = (message: string): void => {
    if (snackbars) snackbars.enqueue(message, { variant: "error" });
    else if (!inlineWarnings.includes(message))
      inlineWarnings = [...inlineWarnings.slice(-9), message];
  };

  // `signal` belongs to the load that asked; once it is aborted (the visitor left or reloaded)
  // nothing more is sent and nothing is kept.
  const translate = async (
    storyDocument: StoryDocument,
    fresh: boolean,
    signal: AbortSignal
  ): Promise<void> => {
    const settings = readLlmTranslationSettings();
    llm = settings;
    const {
      clearCachedTranslations,
      getCachedTranslations,
      setCachedTranslations,
      translateScenario,
      translationCacheKey
    } = await import("#classic/story/llm-translation.js");
    signal.throwIfAborted();
    const key = translationCacheKey(storyDocument.scenarioData.ScenarioId, settings);
    if (fresh) clearCachedTranslations(key);
    const cached = getCachedTranslations(key);
    if (cached) {
      translations = cached;
      return;
    }
    const result = await translateScenario(storyDocument.scenarioData, settings, { signal });
    signal.throwIfAborted();
    // A partial result is shown but not kept, so the next visit asks again.
    if (result.complete) setCachedTranslations(key, result.translations);
    translations = result.translations;
  };

  const regenerateTranslation = async (): Promise<void> => {
    if (!loadedDocument || !controller) {
      showError(labels.noScenarioData);
      return;
    }
    const settings = readLlmTranslationSettings();
    llm = settings;
    if (!hasLlmApiKey(settings)) {
      showError(labels.translationNotConfigured);
      return;
    }
    const signal = controller.signal;
    regenerating = true;
    try {
      await translate(loadedDocument, true, signal);
    } catch (error) {
      if (!signal.aborted && error instanceof Error) showError(error.message);
    } finally {
      regenerating = false;
    }
  };

  // Without a shell's snackbars, warnings list under the stage.
  let snackbars: SnackbarQueue | null = null;
  try {
    snackbars = getSnackbars();
  } catch {
    snackbars = null;
  }

  // Skipped motions for models off stage stay in the console.
  const warn = (reason: string): void => {
    if (isConsoleOnlyStoryWarning(reason) || !settings.showWarning) return;
    if (snackbars) snackbars.enqueue(`Warning: ${reason}`, { variant: "warning" });
    else if (!inlineWarnings.includes(reason))
      inlineWarnings = [...inlineWarnings.slice(-9), reason];
  };

  // Start and end of each load phase on one bar, out of 80.
  const phaseRatios: Record<string, [number, number]> = {
    media: [0, 30],
    "model-data": [30, 35],
    "model-assets": [35, 50],
    "model-motion": [50, 80]
  };
  const phaseLabel = (type: string): string | null =>
    type === "media"
      ? labels.progressMedia
      : type === "model-data"
        ? labels.progressModelData
        : type === "model-assets"
          ? labels.progressModelAssets
          : type === "model-motion"
            ? labels.progressModelMotion
            : type === "render-model"
              ? labels.progressCanvas
              : null;

  const onProgress = (type: string, count: number, total: number, info?: string): void => {
    const label = phaseLabel(type);
    if (label) progressText = `${label}: ${count}/${total}${info ? ` (${info})` : ""}`;
    const ratio = phaseRatios[type];
    if (ratio && total > 0) {
      const next = ((ratio[0] + (count / total) * (ratio[1] - ratio[0])) / 80) * 100;
      loadProgress = Math.max(loadProgress, Math.min(100, next));
    }
  };

  const stageSize = (): [number, number] => {
    const element = stageHost;
    const width = element?.clientWidth || 960;
    const height =
      isPageFullscreen || document.fullscreenElement
        ? element?.clientHeight || Math.round((width * 9) / 16)
        : Math.round((width * 9) / 16);
    return [width, height];
  };

  let destroyed = false;
  let observer: ResizeObserver | null = null;
  let unsubscribe: (() => void) | null = null;
  let controller: AbortController | null = null;

  const teardown = (): void => {
    controller?.abort();
    controller = null;
    observer?.disconnect();
    observer = null;
    unsubscribe?.();
    unsubscribe = null;
    session?.destroy();
    session = null;
  };

  const fail = (error: unknown): void => {
    if (destroyed) return;
    console.error("story player failed to load", error);
    teardown();
    loadStatus = "ready";
    failure = "failed";
    void classifyStoryLoadFailure(error).then((kind) => {
      if (!destroyed && failure !== null) failure = kind;
    });
  };

  const load = async (): Promise<void> => {
    if (loadStatus !== "ready") return;
    teardown();
    failure = null;
    loadStatus = "loading";
    loadProgress = 0;
    progressText = labels.progressScenario;
    selectableChoices = null;
    const active = new AbortController();
    controller = active;
    try {
      const { loadStoryDocument } = await import("#media-lab/lib/story/story-document-loader.js");
      const storyDocument = await loadStoryDocument(documentReference, {
        signal: active.signal,
        onProgress: ({ loadedBytes, totalBytes }) => {
          if (destroyed || active.signal.aborted) return;
          progressText =
            totalBytes !== null
              ? `${labels.progressScenario} ${Math.round((loadedBytes / totalBytes) * 100)}%`
              : labels.progressScenario;
        },
        onWarning: warn
      });
      if (destroyed || active.signal.aborted || !stageHost) return;
      loadedDocument = storyDocument;
      translations = null;
      const llmSettings = readLlmTranslationSettings();
      llm = llmSettings;
      if (
        documentReference.identity.region === "jp" &&
        llmSettings.enableLlmTranslation &&
        hasLlmApiKey(llmSettings)
      ) {
        progressText = labels.progressTranslation;
        // A provider that never answers would hold the story back; past the deadline it plays
        // in the original and Regenerate can try again.
        const translation = new AbortController();
        const stopTranslation = (): void => translation.abort();
        active.signal.addEventListener("abort", stopTranslation);
        let timedOut = false;
        const deadline = setTimeout(() => {
          timedOut = true;
          translation.abort();
        }, TRANSLATION_DEADLINE_MS);
        try {
          await translate(storyDocument, false, translation.signal);
        } catch (error) {
          // A failed translation leaves the story playable in the original.
          if (active.signal.aborted) return;
          if (timedOut) showError(labels.translationTimedOut);
          else console.warn("Translation failed:", error instanceof Error ? error.message : error);
        } finally {
          clearTimeout(deadline);
          active.signal.removeEventListener("abort", stopTranslation);
        }
        if (destroyed || active.signal.aborted || !stageHost) return;
      }
      loadProgress = Math.max(loadProgress, 2);
      const { createStoryPlayerSession } =
        await import("#media-lab/lib/story/story-player-session.js");
      if (destroyed || active.signal.aborted || !stageHost) return;
      const instance = createStoryPlayerSession({
        host: stageHost,
        stageSize: stageSize(),
        storyDocument,
        textResolver,
        settings: {
          voiceVolume: settings.voiceVolume / 100,
          bgmVolume: settings.bgmVolume / 100,
          seVolume: settings.seVolume / 100,
          autoplay: settings.autoplay,
          textAnimation: settings.textAnimation
        },
        callbacks: {
          onProgress,
          onWarning: warn,
          onSelectable: (choices) => {
            if (!destroyed) selectableChoices = choices;
          }
        }
      });
      session = instance;
      unsubscribe = instance.subscribe(({ state }) => {
        if (destroyed || session !== instance) return;
        playerState = state;
        canGoBack = instance.canGoBack;
        if (logOpen) logLines = instance.dialogueLog();
        if (pendingRewind && (state === "ready" || state === "finished")) {
          const kind = pendingRewind;
          pendingRewind = null;
          void (kind === "restart" ? instance.restart() : instance.prevStep());
        }
        if (state === "error") fail(instance.error ?? new Error("Story player failed"));
      });
      observer = new ResizeObserver(() => {
        if (destroyed || session !== instance || !stageHost) return;
        const [width, height] = stageSize();
        instance.resize(width, height);
      });
      observer.observe(stageHost);
      await instance.load();
      if (destroyed || session !== instance || instance.state === "error") return;
      instance.setUiVisible(settings.showUI);
      loadStatus = "loaded";
      void instance.nextStep();
    } catch (error) {
      if (active.signal.aborted || (error instanceof Error && error.name === "AbortError")) return;
      fail(error);
    }
  };

  const advance = (): void => {
    if (loadStatus !== "loaded" || !session || !canClick || selectableChoices) return;
    canClick = false;
    setTimeout(() => {
      canClick = true;
    }, 300);
    if (playerState === "playing") session.abort();
    else if (playerState === "ready") void session.nextStep();
  };

  // The player only rewinds from a settled line, so a rewind pressed mid-line first finishes
  // that line and then runs once the subscribe callback reports the player settled.
  let pendingRewind: "restart" | "previous" | null = null;
  const rewind = (kind: "restart" | "previous"): void => {
    if (!session) return;
    selectableChoices = null;
    if (playerState === "playing") {
      pendingRewind = kind;
      session.abort();
      return;
    }
    pendingRewind = null;
    void (kind === "restart" ? session.restart() : session.prevStep());
  };
  const restart = (): void => rewind("restart");
  const previous = (): void => rewind("previous");
  const next = (): void => {
    if (!session) return;
    selectableChoices = null;
    if (playerState === "playing") session.abort();
    else void session.nextStep();
  };

  const choose = (): void => {
    selectableChoices = null;
    void session?.nextStep();
  };

  const fullscreen = (): void => {
    if (!document.fullscreenElement) void stageContainer?.requestFullscreen?.().catch(() => {});
  };

  const reload = (): void => {
    if (loadStatus === "loading") return;
    teardown();
    pendingRewind = null;
    logOpen = false;
    playerState = "loading";
    loadStatus = "ready";
    void load();
  };

  // Portrait touch screens get a hint and a full-screen button that also asks for landscape
  // where the browser allows it.
  let isPortraitTouch = $state(false);
  let isStageFullscreen = $state(false);
  const fullscreenLandscape = async (): Promise<void> => {
    try {
      if (!document.fullscreenElement) await stageContainer?.requestFullscreen?.();
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      await orientation?.lock?.("landscape");
    } catch {
      // Not every browser allows full screen or an orientation lock; the hint stays.
    }
  };

  onMount(() => {
    const portraitQuery = window.matchMedia?.("(orientation: portrait) and (pointer: coarse)");
    const syncPortrait = (): void => {
      isPortraitTouch = portraitQuery?.matches ?? false;
    };
    syncPortrait();
    portraitQuery?.addEventListener?.("change", syncPortrait);
    const syncStageFullscreen = (): void => {
      isStageFullscreen =
        document.fullscreenElement !== null && document.fullscreenElement === stageContainer;
    };
    document.addEventListener("fullscreenchange", syncStageFullscreen);
    return () => {
      portraitQuery?.removeEventListener?.("change", syncPortrait);
      document.removeEventListener("fullscreenchange", syncStageFullscreen);
    };
  });

  onMount(() => {
    llm = readLlmTranslationSettings();
    // Settings changed in another tab (the content site's Settings page) apply here too.
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === "settings") llm = readLlmTranslationSettings();
    };
    window.addEventListener("storage", onStorage);
    const onFullscreenChange = (): void => {
      if (session && stageHost) {
        const [width, height] = stageSize();
        session.resize(width, height);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      destroyed = true;
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      teardown();
    };
  });

  $effect(() => {
    session?.setVolume({
      voiceVolume: settings.voiceVolume / 100,
      bgmVolume: settings.bgmVolume / 100,
      seVolume: settings.seVolume / 100
    });
  });
  $effect(() => {
    session?.setAutoplay(settings.autoplay);
  });
  $effect(() => {
    session?.setTextAnimation(settings.textAnimation);
  });
  $effect(() => {
    if (loadStatus === "loaded") session?.setUiVisible(settings.showUI);
  });

  const loadButtonText = $derived(
    loadStatus === "ready"
      ? labels.loadReady
      : loadStatus === "loading"
        ? labels.loadLoading
        : labels.loadLoaded
  );
  const sliders = $derived([
    { key: "bgmVolume", label: labels.bgmVolume },
    { key: "voiceVolume", label: labels.voiceVolume },
    { key: "seVolume", label: labels.seVolume }
  ] as const);
  const settingsId = $props.id();
</script>

<div class="cv-container-content" data-load-status={loadStatus}>
  <div class="mb-4 flex flex-wrap items-center justify-evenly gap-2 sm:gap-4">
    <button
      type="button"
      class="cv-button cv-button--contained min-w-[100px] flex-1"
      disabled={loadStatus !== "ready"}
      onclick={() => void load()}
    >
      {loadButtonText}
    </button>
    <button
      type="button"
      class="cv-button cv-button--contained min-w-[100px] flex-1"
      disabled={loadStatus !== "loaded"}
      onclick={fullscreen}
    >
      {labels.fullScreen}
    </button>
    <button
      type="button"
      class="cv-button cv-button--contained min-w-[100px] flex-1"
      disabled={loadStatus !== "loaded"}
      aria-pressed={isPageFullscreen}
      onclick={() => (isPageFullscreen = !isPageFullscreen)}
    >
      {labels.pageFullScreen}
    </button>
    {#if translationOffered}
      <button
        type="button"
        class="cv-button cv-button--contained min-w-[100px] flex-1"
        disabled={loadStatus !== "loaded" || regenerating}
        aria-busy={regenerating}
        onclick={() => void regenerateTranslation()}
      >
        {#if regenerating}
          <span
            class="cv-circular-progress"
            style:--cv-circular-size="20px"
            role="progressbar"
            aria-label={labels.regeneratingTranslation}
          >
            <svg viewBox="22 22 44 44"
              ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
            >
          </span>
        {/if}
        {regenerating ? labels.regeneratingTranslation : labels.regenerateTranslation}
      </button>
    {/if}
    <button
      type="button"
      class="cv-button cv-button--contained min-w-[100px] flex-1"
      aria-expanded={showSettings}
      aria-controls={`${settingsId}-settings`}
      onclick={() => (showSettings = !showSettings)}
    >
      {showSettings ? labels.hideSettings : labels.showSettings}
    </button>
  </div>

  <Collapse open={showSettings} id={`${settingsId}-settings`}>
    <div class="cv-paper-container">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <div class="flex items-center justify-center p-2">
          <Checkbox bind:checked={settings.autoplay} label={labels.autoPlay} />
        </div>
        <div class="flex items-center justify-center p-2">
          <Checkbox bind:checked={settings.textAnimation} label={labels.textAnimation} />
        </div>
        <div class="flex items-center justify-center p-2">
          <Checkbox bind:checked={settings.showUI} label={labels.showUI} />
        </div>
        {#each sliders as slider (slider.key)}
          <label class="flex flex-col p-2">
            <span class="cv-body1">{slider.label}</span>
            <span class="flex items-center gap-2">
              <Icon icon="mdi:volume-low" class="size-6 shrink-0" aria-hidden="true" />
              <input
                class="cv-slider"
                type="range"
                min="0"
                max="100"
                bind:value={settings[slider.key]}
                style:--cv-slider-fill={`${settings[slider.key]}%`}
              />
              <Icon icon="mdi:volume-high" class="size-6 shrink-0" aria-hidden="true" />
            </span>
          </label>
        {/each}
        <div class="flex items-center justify-center p-2">
          <Checkbox bind:checked={settings.showWarning} label={labels.showWarning} />
        </div>
      </div>
      {#if documentReference.identity.region === "jp"}
        <LlmSettingsPanel onchange={(next) => (llm = next)} />
      {/if}
    </div>
  </Collapse>

  {#if failure}
    <div class="cv-alert cv-alert--error my-2" role="alert">
      <div class="cv-alert__message">
        {failure === "media-missing" ? labels.mediaMissing : labels.loadFailed}
      </div>
      {#if controls?.reload && failure !== "media-missing"}
        <span class="cv-alert__action">
          <button
            type="button"
            class="cv-button cv-button--small cv-button--inherit"
            onclick={reload}>{controls.reload}</button
          >
        </span>
      {/if}
    </div>
  {/if}

  {#if controls?.rotateToPlay && isPortraitTouch && !isStageFullscreen}
    <div class="cv-alert cv-alert--info my-2" role="note" data-rotate-hint>
      <span class="cv-alert__icon"
        ><Icon icon="mdi:phone-rotate-landscape" aria-hidden="true" /></span
      >
      <div class="cv-alert__message">{controls.rotateToPlay}</div>
      {#if loadStatus === "loaded"}
        <span class="cv-alert__action">
          <button
            type="button"
            class="cv-button cv-button--small cv-button--inherit"
            onclick={() => void fullscreenLandscape()}>{labels.fullScreen}</button
          >
        </span>
      {/if}
    </div>
  {/if}

  {#if loadStatus === "loading"}
    <div
      class="cv-linear-progress"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={Math.round(loadProgress)}
    >
      <span class="cv-linear-progress__bar" style:transform={`translateX(${loadProgress - 100}%)`}
      ></span>
    </div>
    <p class="cv-body1">{progressText}</p>
  {/if}

  <!-- Mounted from the first load so the player can draw into it, invisible until ready. -->
  <div
    bind:this={stageContainer}
    class="relative select-none"
    class:invisible={loadStatus !== "loaded"}
    class:hidden={loadStatus === "ready" && !session}
    style:position={isPageFullscreen ? "fixed" : undefined}
    style:inset={isPageFullscreen ? "0" : undefined}
    style:z-index={isPageFullscreen ? "calc(var(--cv-z-drawer) + 1)" : undefined}
    style:background-color="#fefefe"
    class:flex={isPageFullscreen}
    class:flex-col={isPageFullscreen}
    data-stage
  >
    {#if controls}
      <!-- AUTO and the interface toggle mirror the settings. -->
      <div
        class="cv-paper cv-elevation-0 flex flex-wrap items-center justify-center gap-1 py-1"
        data-player-controls
      >
        <Tooltip title={controls.restart}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={controls.restart}
            disabled={!session || !canGoBack}
            onclick={restart}
          >
            <Icon icon="mdi:skip-backward" class="size-6" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={controls.previous}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={controls.previous}
            disabled={!session || !canGoBack}
            onclick={previous}
          >
            <Icon icon="mdi:skip-previous" class="size-6" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={controls.next}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={controls.next}
            disabled={!session || playerState === "finished"}
            onclick={next}
          >
            <Icon icon="mdi:skip-next" class="size-6" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={controls.autoplay}>
          <button
            type="button"
            class={[
              "cv-toggle-button cv-toggle-button--small cv-toggle-button--primary",
              settings.autoplay && "cv-toggle-button--selected"
            ]}
            aria-label={controls.autoplay}
            aria-pressed={settings.autoplay}
            disabled={!session}
            onclick={() => (settings.autoplay = !settings.autoplay)}
          >
            AUTO
          </button>
        </Tooltip>
        <Tooltip title={controls.textLog}>
          <button
            type="button"
            class="cv-icon-button"
            class:cv-icon-button--primary={logOpen}
            aria-label={controls.textLog}
            aria-expanded={logOpen}
            disabled={!session}
            onclick={() => void toggleLog()}
          >
            <Icon icon="mdi:text-box-outline" class="size-6" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={settings.showUI ? controls.hideInterface : controls.showInterface}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={settings.showUI ? controls.hideInterface : controls.showInterface}
            aria-pressed={!settings.showUI}
            disabled={!session}
            onclick={() => (settings.showUI = !settings.showUI)}
          >
            <Icon
              icon={settings.showUI ? "mdi:eye-off-outline" : "mdi:eye-outline"}
              class="size-6"
              aria-hidden="true"
            />
          </button>
        </Tooltip>
        {#if controls.reload}
          <Tooltip title={controls.reload}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={controls.reload}
              disabled={!session || loadStatus !== "loaded"}
              onclick={reload}
            >
              <Icon icon="mdi:reload" class="size-6" aria-hidden="true" />
            </button>
          </Tooltip>
        {/if}
      </div>
    {/if}
    <div class={["relative", isPageFullscreen && "min-h-0 w-full flex-1"]}>
      <div
        bind:this={stageHost}
        class={isPageFullscreen ? "size-full" : "aspect-video w-full"}
        role="button"
        tabindex="0"
        aria-label={labels.next}
        onclick={advance}
        onkeydown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            advance();
          }
        }}
      ></div>
      {#if playerState === "playing" && loadStatus === "loaded"}
        <span
          class="cv-circular-progress pointer-events-none absolute top-0.5 left-0.5"
          style:--cv-circular-size="20px"
          role="progressbar"
          aria-label={labels.loadLoading}
        >
          <svg viewBox="22 22 44 44"
            ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
          >
        </span>
      {/if}
      {#if selectableChoices && playerState === "ready"}
        <div class="absolute inset-0 grid place-items-center bg-black/40">
          <div class="flex flex-col items-center gap-2">
            {#each selectableChoices as choice, index (index)}
              <button type="button" class="cv-button cv-button--contained" onclick={choose}>
                {choice}
              </button>
            {/each}
          </div>
        </div>
      {/if}
      {#if playerState === "finished"}
        <div
          class="pointer-events-none absolute inset-0 flex items-center justify-center"
          style:background-color="rgba(255, 255, 255, 0.7)"
        >
          <p class="cv-h6" style:color="rgba(0, 0, 0, 0.87)">{labels.storyEnded}</p>
        </div>
      {/if}
    </div>
    {#if isPageFullscreen}
      <button
        type="button"
        class="cv-icon-button cv-icon-button--large cv-icon-button--primary absolute top-0 right-0"
        aria-label={labels.exitPageFullScreen}
        onclick={() => (isPageFullscreen = false)}
      >
        <Icon icon="mdi:close" class="size-6" aria-hidden="true" />
      </button>
    {/if}
    {#if controls && logOpen && TextLogComponent}
      <TextLogComponent lines={logLines} labels={controls} onclose={() => (logOpen = false)} />
    {/if}
  </div>

  {#if inlineWarnings.length > 0 && settings.showWarning}
    <ul class="mt-2 flex list-none flex-col gap-1 p-0">
      {#each inlineWarnings as warning (warning)}
        <li class="cv-alert cv-alert--warning"><div class="cv-alert__message">{warning}</div></li>
      {/each}
    </ul>
  {/if}
</div>
