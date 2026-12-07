<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onMount, tick } from "svelte";
  import type { StoryDialogueLine } from "@platform/live2d-story-player";
  import type { StoryDocumentReference } from "#lib/live2d/story-document.js";
  import type {
    StoryPlayerSession,
    StoryPlayerSessionState
  } from "#lib/story/story-player-session.js";
  import {
    classifyStoryLoadFailure,
    type StoryLoadFailureKind
  } from "#lib/story/story-load-failure.js";
  import { deriveStoryPlayerStatus } from "#lib/story/story-player-status.js";
  import { focusRing, panelClass, panelHeadingClass } from "./story-reader-classes";

  /**
   * Browser-only Live2D story player host. Mounts the ported playback engine
   * into a 16:9 stage and exposes click-to-advance plus a controls deck.
   * Pixi, Howler, and the Cubism runtime are only imported here, in the
   * browser, after hydration.
   */
  interface Props {
    documentReference: StoryDocumentReference;
    /** Starts loading on mount instead of waiting for the first click. */
    autoStart?: boolean;
    /** Tears this host down and mounts a fresh one; hides the reload button when absent. */
    onReload?: () => void;
    labels: {
      tapToLoad: string;
      tapToPlay: string;
      tapToContinue: string;
      rotateToPlay: string;
      restart: string;
      previous: string;
      next: string;
      autoplay: string;
      fullscreen: string;
      textLog: string;
      textLogClose: string;
      textLogEmpty: string;
      hideInterface: string;
      showInterface: string;
      textAnimation: string;
      voiceVolume: string;
      bgmVolume: string;
      seVolume: string;
      loading: string;
      loadFailed: string;
      loadFailedMediaMissing: string;
      retry: string;
      reload: string;
      statusPlaying: string;
      statusFinished: string;
      cancel: string;
      warnings: string;
      volume: string;
      playback: string;
      phaseAssets: string;
      phaseModels: string;
      phaseModelFiles: string;
      phaseMotions: string;
      phaseStage: string;
    };
  }

  let { documentReference, labels, autoStart = false, onReload }: Props = $props();
  const uid = $props.id();

  let stageHost: HTMLDivElement | undefined = $state();
  let stageContainer: HTMLDivElement | undefined = $state();
  // Raw state: the session wraps pixi/Howler internals that must not be
  // deep-proxied; only reassignment (mount/cleanup) needs to be reactive.
  let session: StoryPlayerSession | null = $state.raw(null);
  let playerState = $state<StoryPlayerSessionState>("loading");
  let loadFailed = $state(false);
  let loadFailureKind = $state<StoryLoadFailureKind>("failed");
  let failureSerial = 0;
  // Loading is opt-in: the stage shows "Click to load" until the user asks
  // for it, so a story only downloads its assets when actually opened.
  let loadStarted = $state(false);
  let startLoading: () => void = () => {};
  let cancelLoading = $state<() => void>(() => {});
  let scenarioProgress = $state<{ loadedBytes: number; totalBytes: number | null } | null>(null);
  let isFullscreen = $state(false);
  // True only on touch devices held upright (pointer: coarse keeps desktop
  // narrow windows unaffected); playback is landscape-only there.
  let isPortraitCoarse = $state(false);
  // Any touch device, held either way: its screen is often wider than 16:9 and
  // too short for a full-width stage, so the stage is fitted to the screen.
  let isCoarsePointer = $state(false);
  /* Per-phase load progress (media / model data / model files / motions),
     keyed by Live2DLoadProgressType. Phases start at different times, so an
     aggregate count/total would jump backwards whenever a new phase's total
     joins the denominator; each phase gets its own monotonically filling
     bar instead. */
  let loadBuckets = $state<Record<string, { count: number; total: number }>>({});
  let currentLoadItem = $state("");
  let warnings = $state<string[]>([]);
  let autoplay = $state(false);
  let textAnimation = $state(true);
  let voiceVolume = $state(0.8);
  let bgmVolume = $state(0.5);
  let seVolume = $state(0.8);
  // SimpleSelectable overlay: the parked effect's choice labels; the picked
  // one highlights briefly before playback resumes. The choice is purely
  // cosmetic — the scenario carries no branch data behind it.
  let selectableChoices = $state<string[] | null>(null);
  let chosenChoice = $state<number | null>(null);
  let selectableTimer: ReturnType<typeof setTimeout> | null = null;
  // Text log drawer: the lines are read from the session when it opens and
  // after each state change, so rewinds shorten the list on their own.
  let logOpen = $state(false);
  let logLines = $state.raw<StoryDialogueLine[]>([]);
  let logList: HTMLOListElement | undefined = $state();
  let logButton: HTMLButtonElement | undefined = $state();
  let logCloseButton: HTMLButtonElement | undefined = $state();
  // Hidden interface: dialog box, captions, and controls are out of the way
  // so the stage can be looked at; playback itself is unaffected.
  let interfaceHidden = $state(false);

  const stageSizeFor = (element: HTMLElement): [number, number] => {
    const width = element.clientWidth || 960;
    const height = Math.round((width * 9) / 16);
    return [width, height];
  };

  const pushWarning = (reason: string): void => {
    // Warnings are keyed by text in the list; a repeat adds no information.
    if (warnings.includes(reason)) return;
    warnings = [...warnings.slice(-9), reason];
  };

  const dismissSelectable = (): void => {
    if (selectableTimer !== null) {
      clearTimeout(selectableTimer);
      selectableTimer = null;
    }
    selectableChoices = null;
    chosenChoice = null;
  };

  const chooseSelectable = (index: number): void => {
    if (!selectableChoices || chosenChoice !== null) return;
    chosenChoice = index;
    selectableTimer = setTimeout(() => {
      selectableTimer = null;
      dismissSelectable();
      void session?.nextStep();
    }, 600);
  };

  const refreshLog = (): void => {
    logLines = session?.dialogueLog() ?? [];
  };

  const openLog = async (): Promise<void> => {
    refreshLog();
    logOpen = true;
    await tick();
    logCloseButton?.focus();
  };

  const closeLog = async (): Promise<void> => {
    logOpen = false;
    await tick();
    logButton?.focus();
  };

  const setInterfaceHidden = (hidden: boolean): void => {
    interfaceHidden = hidden;
    session?.setUiVisible(!hidden);
    if (hidden) logOpen = false;
  };

  /* Fullscreen playback on the stage container; locking the orientation to
     landscape is best-effort — Android honours it inside fullscreen, iOS
     Safari exposes neither API and just ignores it. */
  const lockLandscape = async (): Promise<void> => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      await orientation.lock?.("landscape");
    } catch {
      // Unsupported or denied; fullscreen alone is still fine.
    }
  };

  const unlockOrientation = (): void => {
    try {
      (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.();
    } catch {
      // Nothing to unlock.
    }
  };

  const enterStageFullscreen = async (): Promise<void> => {
    const element = stageContainer as
      (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }) | undefined;
    if (!element) return;
    try {
      if (element.requestFullscreen) await element.requestFullscreen();
      else await element.webkitRequestFullscreen?.();
      await lockLandscape();
    } catch {
      // Fullscreen denied; stay in the normal layout.
    }
  };

  const toggleFullscreen = async (): Promise<void> => {
    if (document.fullscreenElement) {
      unlockOrientation();
      try {
        await document.exitFullscreen();
      } catch {
        // Already gone.
      }
      return;
    }
    await enterStageFullscreen();
  };

  onMount(() => {
    let instance: StoryPlayerSession | null = null;
    let observer: ResizeObserver | null = null;
    let unsubscribe: (() => void) | null = null;
    let documentController: AbortController | null = null;
    let destroyed = false;

    const reportLoadFailure = (error: unknown): void => {
      if (destroyed) return;
      console.error("story player failed to mount", error);
      loadFailed = true;
      loadFailureKind = "failed";
      playerState = "error";
      scenarioProgress = null;
      // A confirmed-missing media file is final; retrying cannot fix it. A
      // probe that outlives a retry must not label the newer failure.
      failureSerial += 1;
      const serial = failureSerial;
      void classifyStoryLoadFailure(error).then((kind) => {
        if (!destroyed && loadFailed && serial === failureSerial) loadFailureKind = kind;
      });
    };

    const mount = async (): Promise<void> => {
      if (!stageHost || destroyed) return;
      const controller = new AbortController();
      documentController = controller;
      try {
        const { loadStoryDocument } = await import("#lib/story/story-document-loader.js");
        const storyDocument = await loadStoryDocument(documentReference, {
          signal: controller.signal,
          onProgress: (progress) => {
            if (destroyed || controller.signal.aborted) return;
            scenarioProgress = progress;
          },
          onWarning: (reason) => {
            if (destroyed || controller.signal.aborted) return;
            pushWarning(reason);
          }
        });
        if (destroyed || controller.signal.aborted || !stageHost) return;
        scenarioProgress = null;

        const { createStoryPlayerSession } = await import("#lib/story/story-player-session.js");
        if (destroyed || controller.signal.aborted || !stageHost) return;
        const [width, height] = stageSizeFor(stageHost);
        instance = createStoryPlayerSession({
          host: stageHost,
          stageSize: [width, height],
          storyDocument,
          settings: {
            voiceVolume,
            bgmVolume,
            seVolume,
            autoplay,
            textAnimation
          },
          callbacks: {
            onProgress: (type, count, total, info) => {
              currentLoadItem = info ?? "";
              loadBuckets = { ...loadBuckets, [type]: { count, total } };
            },
            onWarning: pushWarning,
            onSelectable: (choices) => {
              if (destroyed) return;
              selectableChoices = choices;
              chosenChoice = null;
            }
          }
        });
        session = instance;
        const activeInstance = instance;
        unsubscribe = activeInstance.subscribe(({ state }) => {
          if (destroyed || instance !== activeInstance) return;
          playerState = state;
          loadFailed = state === "error";
          // Leaving the error state makes any in-flight failure probe stale.
          if (state !== "error") failureSerial += 1;
        });
        observer = new ResizeObserver(() => {
          if (destroyed || !stageHost || instance !== activeInstance) return;
          const [nextWidth, nextHeight] = stageSizeFor(stageHost);
          activeInstance.resize(nextWidth, nextHeight);
        });
        observer.observe(stageHost);

        await activeInstance.load();
      } catch (error) {
        if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
          return;
        }
        reportLoadFailure(error);
      } finally {
        if (documentController === controller) documentController = null;
      }
    };
    startLoading = (): void => {
      if (destroyed) return;
      if (instance) {
        if (instance.state !== "error") return;
        loadFailed = false;
        failureSerial += 1;
        loadFailureKind = "failed";
        scenarioProgress = null;
        void instance.retry().catch(reportLoadFailure);
        return;
      }
      if (loadStarted && !loadFailed) return;
      loadStarted = true;
      loadFailed = false;
      failureSerial += 1;
      loadFailureKind = "failed";
      playerState = "loading";
      scenarioProgress = null;
      loadBuckets = {};
      void mount();
    };

    cancelLoading = (): void => {
      if (destroyed || !loadStarted || playerState !== "loading") return;
      documentController?.abort();
      unsubscribe?.();
      unsubscribe = null;
      observer?.disconnect();
      observer = null;
      const currentInstance = instance;
      instance = null;
      session = null;
      currentInstance?.destroy();
      loadStarted = false;
      loadFailed = false;
      scenarioProgress = null;
      loadBuckets = {};
      currentLoadItem = "";
      playerState = "destroyed";
    };

    const portraitQuery = window.matchMedia("(orientation: portrait) and (pointer: coarse)");
    const coarseQuery = window.matchMedia("(pointer: coarse)");
    const syncPortrait = (): void => {
      isPortraitCoarse = portraitQuery.matches;
    };
    const syncCoarse = (): void => {
      isCoarsePointer = coarseQuery.matches;
    };
    const syncFullscreen = (): void => {
      isFullscreen = document.fullscreenElement === stageContainer;
    };
    syncPortrait();
    syncCoarse();
    portraitQuery.addEventListener("change", syncPortrait);
    coarseQuery.addEventListener("change", syncCoarse);
    document.addEventListener("fullscreenchange", syncFullscreen);
    // Portrait touch devices load through the fullscreen gate instead.
    if (autoStart && !isPortraitCoarse) startLoading();

    return () => {
      destroyed = true;
      documentController?.abort();
      portraitQuery.removeEventListener("change", syncPortrait);
      coarseQuery.removeEventListener("change", syncCoarse);
      document.removeEventListener("fullscreenchange", syncFullscreen);
      if (selectableTimer !== null) {
        clearTimeout(selectableTimer);
        selectableTimer = null;
      }
      observer?.disconnect();
      unsubscribe?.();
      instance?.destroy();
      session = null;
    };
  });

  const onStageClick = (): void => {
    if (!loadStarted) {
      // The load tap is the user gesture fullscreen needs; on a touch device
      // the stage only fits the screen properly once it is fullscreen.
      if (isCoarsePointer && !isFullscreen) void enterStageFullscreen();
      startLoading();
      return;
    }
    if (!session) return;
    // Bringing the interface back must not also skip a line.
    if (interfaceHidden) {
      setInterfaceHidden(false);
      return;
    }
    if (playerState === "playing") {
      session.abort();
      return;
    }
    if (playerState === "ready") {
      void session.nextStep();
    }
  };

  // Icon-only buttons on the stage; the label lives in the tooltip and
  // aria-label. Disabled ones stay legible so an unavailable step does not
  // read as a missing one. 44px from `md`; narrower stages keep the compact
  // size with a 44px hit area so the bar still fits across the stage.
  const controlButtonBase =
    "btn btn-circle btn-sm touch-target border-0 shadow-none md:size-11 md:min-h-11";
  const controlButtonIdle =
    "bg-transparent text-white hover:bg-white/15 disabled:bg-transparent disabled:text-white/50";
  // One rounded bar holding the stage controls at the top end of the stage.
  const controlBar =
    "absolute inset-e-2 top-2 z-10 flex items-center gap-2 rounded-full bg-black/60 p-1 md:inset-e-3 md:top-3 md:gap-1.5";
  const controlButtonClass = `${controlButtonBase} ${controlButtonIdle}`;

  // Largest 16:9 box that fits the screen's height, so a screen wider than
  // 16:9 gets side bars instead of a stage cut off at the bottom.
  const fittedStageWidth = "min(100%, calc(100dvh * 16 / 9))";

  const percent = (value: number): string => `${Math.round(value * 100)}%`;
  const volumeSliders = $derived([
    { label: labels.voiceVolume, get: () => voiceVolume, set: (v: number) => (voiceVolume = v) },
    { label: labels.bgmVolume, get: () => bgmVolume, set: (v: number) => (bgmVolume = v) },
    { label: labels.seVolume, get: () => seVolume, set: (v: number) => (seVolume = v) }
  ]);

  const applyVolume = (): void => {
    session?.setVolume({
      voiceVolume,
      bgmVolume,
      seVolume
    });
  };

  const phaseOrder = ["media", "model-data", "model-assets", "model-motion", "render-model"];
  const phaseName = (type: string): string =>
    type === "media"
      ? labels.phaseAssets
      : type === "model-data"
        ? labels.phaseModels
        : type === "model-assets"
          ? labels.phaseModelFiles
          : type === "model-motion"
            ? labels.phaseMotions
            : type === "render-model"
              ? labels.phaseStage
              : type;
  const loadPhases = $derived.by(() => {
    return Object.entries(loadBuckets)
      .filter(([, bucket]) => bucket.total > 0)
      .sort((a, b) => {
        const indexA = phaseOrder.indexOf(a[0]);
        const indexB = phaseOrder.indexOf(b[0]);
        return (
          (indexA < 0 ? phaseOrder.length : indexA) - (indexB < 0 ? phaseOrder.length : indexB)
        );
      })
      .map(([type, bucket]) => ({
        type,
        name: phaseName(type),
        count: bucket.count,
        total: bucket.total
      }));
  });
  /* The start affordance sits centered on the still-black stage until the
     user advances for the first time, then never comes back. Playback state
     is not written out anywhere below the stage, matching the game. */
  let hasStarted = $state(false);
  const status = $derived(
    deriveStoryPlayerStatus({
      loadStarted,
      sessionState: playerState,
      loadFailed,
      hasStarted,
      warningCount: warnings.length
    })
  );
  const showStartHint = $derived(status.phase === "ready");
  // Loading and failure already announce themselves through their overlays;
  // the remaining phases get a screen-reader-only status line.
  const statusText = $derived(
    {
      ready: labels.tapToPlay,
      waiting: labels.tapToContinue,
      playing: labels.statusPlaying,
      finished: labels.statusFinished
    }[status.phase as "ready" | "waiting" | "playing" | "finished"] ?? ""
  );
  const reloadable = $derived(
    onReload !== undefined && ["ready", "playing", "waiting", "finished"].includes(status.phase)
  );

  $effect(() => {
    if (playerState === "playing") hasStarted = true;
  });

  // Keep the open log in step with the session (new line, rewind, restart).
  $effect(() => {
    void playerState;
    if (logOpen) refreshLog();
  });

  // Follow the newest line whenever the list grows or the drawer opens.
  $effect(() => {
    void logLines;
    if (logOpen && logList) logList.scrollTop = logList.scrollHeight;
  });

  /* Landscape-only playback on touch devices. Entering the portrait gate
     also stops any running playback so nothing advances while hidden. */
  const portraitGate = $derived(isPortraitCoarse && !isFullscreen);

  $effect(() => {
    if (!portraitGate) return;
    logOpen = false;
    if (autoplay) {
      autoplay = false;
      session?.setAutoplay(false);
    }
    if (playerState === "playing") session?.abort();
  });
</script>

<div
  class="flex flex-col gap-3"
  data-player-phase={status.phase}
  data-player-warning={status.warning}
>
  <p class="sr-only" role="status" aria-live="polite">{statusText}</p>
  <div
    bind:this={stageContainer}
    class={`relative aspect-video w-full overflow-hidden rounded-2xl border border-(--archive-border-subtle) bg-black ${
      isCoarsePointer && !isFullscreen ? "mx-auto" : ""
    }`}
    style:width={isCoarsePointer && !isFullscreen ? fittedStageWidth : undefined}
  >
    <div
      bind:this={stageHost}
      class={isFullscreen
        ? "absolute top-1/2 left-1/2 aspect-video -translate-1/2"
        : "absolute inset-0"}
      style:width={isFullscreen ? fittedStageWidth : undefined}
      role="button"
      aria-label={!loadStarted ? labels.tapToLoad : labels.next}
      onclick={onStageClick}
      onkeydown={(event) => {
        if (event.key === "Enter" || event.key === " ") onStageClick();
      }}
      tabindex="0"
    ></div>
    {#if loadStarted && playerState !== "loading" && !loadFailed && interfaceHidden}
      <div
        class={`${controlBar} opacity-50 transition-opacity hover:opacity-100 focus-within:opacity-100`}
      >
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.showInterface}
          title={labels.showInterface}
          onclick={() => setInterfaceHidden(false)}
        >
          <Icon icon="mdi:eye-outline" class="size-5" aria-hidden="true" />
        </button>
      </div>
    {:else if loadStarted && playerState !== "loading" && !loadFailed}
      <div class={controlBar}>
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.restart}
          title={labels.restart}
          onclick={() => {
            dismissSelectable();
            void session?.restart();
          }}
          disabled={!session || !session.canGoBack || loadFailed}
        >
          <Icon icon="mdi:skip-backward" class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.previous}
          title={labels.previous}
          onclick={() => {
            dismissSelectable();
            void session?.prevStep();
          }}
          disabled={!session || !session.canGoBack || loadFailed}
        >
          <Icon icon="mdi:skip-previous" class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.next}
          title={labels.next}
          onclick={() => {
            dismissSelectable();
            if (playerState === "playing") session?.abort();
            else void session?.nextStep();
          }}
          disabled={!session || playerState === "finished" || loadFailed}
        >
          <Icon icon="mdi:skip-next" class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class={`${controlButtonBase} text-[10px] font-bold tracking-wide ${
            autoplay ? "btn-success text-success-content" : controlButtonIdle
          }`}
          aria-pressed={autoplay}
          aria-label={labels.autoplay}
          title={labels.autoplay}
          onclick={() => {
            autoplay = !autoplay;
            session?.setAutoplay(autoplay);
          }}
          disabled={!session || loadFailed}
        >
          AUTO
        </button>
        <button
          bind:this={logButton}
          type="button"
          class={controlButtonClass}
          aria-label={labels.textLog}
          title={labels.textLog}
          aria-expanded={logOpen}
          onclick={() => (logOpen ? void closeLog() : void openLog())}
          disabled={!session || loadFailed}
        >
          <Icon icon="mdi:text-box-outline" class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.hideInterface}
          title={labels.hideInterface}
          onclick={() => setInterfaceHidden(true)}
          disabled={!session || loadFailed}
        >
          <Icon icon="mdi:eye-off-outline" class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class={controlButtonClass}
          aria-label={labels.fullscreen}
          title={labels.fullscreen}
          aria-pressed={isFullscreen}
          onclick={() => void toggleFullscreen()}
        >
          <Icon
            icon={isFullscreen ? "mdi:fullscreen-exit" : "mdi:fullscreen"}
            class="size-5"
            aria-hidden="true"
          />
        </button>
      </div>
    {/if}
    {#if logOpen && !interfaceHidden}
      <div
        class="absolute inset-e-0 top-12 bottom-0 z-20 md:top-17 flex w-80 max-w-[85%] flex-col bg-black/85 text-white max-sm:inset-x-0 max-sm:top-auto max-sm:h-3/5 max-sm:w-full max-sm:max-w-none"
        role="dialog"
        aria-label={labels.textLog}
        tabindex="-1"
        onkeydown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            void closeLog();
          }
        }}
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-white/15 py-1.5 ps-3 pe-2"
        >
          <h2 class="text-sm font-semibold">{labels.textLog}</h2>
          <button
            bind:this={logCloseButton}
            type="button"
            class={controlButtonClass}
            aria-label={labels.textLogClose}
            title={labels.textLogClose}
            onclick={() => void closeLog()}
          >
            <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
          </button>
        </div>
        {#if logLines.length === 0}
          <p class="px-3 py-4 text-sm text-white/70">{labels.textLogEmpty}</p>
        {:else}
          <ol bind:this={logList} class="flex grow flex-col gap-3 overflow-y-auto p-3">
            {#each logLines as line, index (index)}
              <li class="text-sm/relaxed">
                <p class="text-xs font-semibold text-white/70">{line.speaker}</p>
                <p class="wrap-break-word whitespace-pre-line">{line.text}</p>
                {#if line.translatedText}
                  <p class="wrap-break-word whitespace-pre-line text-white/70">
                    {line.translatedText}
                  </p>
                {/if}
              </li>
            {/each}
          </ol>
        {/if}
      </div>
    {/if}
    <!-- Choices surface only once the parked step fully settled (voices
         included): picking while the engine is still busy would get the
         follow-up nextStep dropped by its busy guard. -->
    {#if selectableChoices && playerState === "ready"}
      <div class="absolute inset-0 z-5 grid place-items-center bg-black/45 px-4">
        <div class="flex max-w-full flex-col items-center gap-2">
          {#each selectableChoices as choice, index (choice)}
            <button
              type="button"
              class={`btn btn-sm touch-target max-w-xs truncate rounded-full border-0 shadow-none ${
                chosenChoice === index ? "btn-primary" : "bg-black/60 text-white hover:bg-black/80"
              }`}
              onclick={() => chooseSelectable(index)}
            >
              {choice}
            </button>
          {/each}
        </div>
      </div>
    {/if}
    {#if loadFailed}
      <div class="absolute inset-0 grid place-items-center bg-black/70 text-white">
        <div class="flex flex-col items-center gap-3 px-6 text-center">
          <p class="flex items-center gap-2 text-sm" role="alert">
            <Icon icon="mdi:alert-circle-outline" class="size-5" aria-hidden="true" />
            {loadFailureKind === "media-missing"
              ? labels.loadFailedMediaMissing
              : labels.loadFailed}
          </p>
          {#if loadFailureKind !== "media-missing"}
            <button
              type="button"
              class="btn min-h-11 rounded-xl border-white/40 text-white btn-outline hover:border-white hover:bg-white/10 hover:text-white"
              onclick={() => startLoading()}
            >
              <Icon icon="mdi:reload" class="size-4" aria-hidden="true" />
              {labels.retry}
            </button>
          {/if}
        </div>
      </div>
    {:else if portraitGate}
      <div class="absolute inset-0 z-20 grid place-items-center bg-black/80 text-white">
        <div class="flex flex-col items-center gap-4 px-6 text-center">
          <Icon
            icon="mdi:phone-rotate-landscape"
            class="size-14 text-white/90"
            aria-hidden="true"
          />
          <p class="text-sm text-white/90">{labels.rotateToPlay}</p>
          <button
            type="button"
            class="btn btn-circle size-12! min-h-12! border-0 bg-white/15 text-white shadow-none hover:bg-white/25"
            aria-label={labels.fullscreen}
            title={labels.fullscreen}
            onclick={() => {
              void enterStageFullscreen();
              startLoading();
            }}
          >
            <Icon icon="mdi:fullscreen" class="size-6" aria-hidden="true" />
          </button>
        </div>
      </div>
    {:else if !loadStarted}
      <div class="pointer-events-none absolute inset-0 grid place-items-center">
        <div class="flex flex-col items-center gap-3 text-white/90">
          <Icon icon="mdi:download-circle-outline" class="size-16" aria-hidden="true" />
          <span class="text-sm">{labels.tapToLoad}</span>
        </div>
      </div>
    {:else if playerState === "loading"}
      <div
        class="absolute inset-0 grid place-items-center bg-black/70 text-white"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div class="flex w-2/3 max-w-xs flex-col items-center gap-3">
          <span class="loading loading-spinner loading-md" aria-hidden="true"></span>
          <span class="text-sm">{labels.loading}</span>
          {#if loadPhases.length > 0}
            <div class="flex w-full flex-col gap-1.5">
              {#each loadPhases as phase (phase.type)}
                <div class="flex items-center gap-2 text-xs text-white/80">
                  <span class="w-20 shrink-0 truncate text-end">{phase.name}</span>
                  <progress
                    class="progress progress-primary h-2 grow"
                    value={phase.count}
                    max={phase.total}
                  ></progress>
                  <span class="w-14 shrink-0 tabular-nums">{phase.count}/{phase.total}</span>
                </div>
              {/each}
            </div>
            <p class="w-full truncate text-center text-xs text-white/70">
              {currentLoadItem}
            </p>
          {/if}
          {#if scenarioProgress}
            <div class="flex w-full items-center gap-2 text-xs text-white/80">
              <span class="w-20 shrink-0 truncate text-end">{labels.phaseAssets}</span>
              {#if scenarioProgress.totalBytes !== null}
                <progress
                  class="progress progress-primary h-2 grow"
                  value={Math.min(scenarioProgress.loadedBytes, scenarioProgress.totalBytes)}
                  max={scenarioProgress.totalBytes}
                ></progress>
                <span class="w-14 shrink-0 text-end tabular-nums">
                  {Math.round((scenarioProgress.loadedBytes / scenarioProgress.totalBytes) * 100)}%
                </span>
              {:else}
                <progress class="progress progress-primary h-2 grow" max="1"></progress>
                <span class="w-14 shrink-0 text-end tabular-nums">
                  {scenarioProgress.loadedBytes.toLocaleString()}
                </span>
              {/if}
            </div>
          {/if}
          <button
            type="button"
            class="btn min-h-11 rounded-xl border-white/40 text-white btn-outline hover:border-white hover:bg-white/10 hover:text-white"
            onclick={cancelLoading}
          >
            {labels.cancel}
          </button>
        </div>
      </div>
    {:else if showStartHint}
      <div class="pointer-events-none absolute inset-0 grid place-items-center">
        <div class="flex flex-col items-center gap-3 text-white/90">
          <Icon icon="mdi:play-circle-outline" class="size-16" aria-hidden="true" />
          <span class="text-sm">{labels.tapToPlay}</span>
        </div>
      </div>
    {/if}
    {#if playerState !== "loading" && !loadFailed && !portraitGate && !interfaceHidden}
      {#if autoplay}
        <span
          class="badge badge-success pointer-events-none absolute inset-e-3 bottom-3 font-bold tracking-wide"
          aria-hidden="true"
        >
          AUTO
        </span>
      {:else if playerState === "ready" && !selectableChoices}
        <span
          class="pointer-events-none absolute inset-e-3 bottom-3 rounded-field bg-black/45 px-2 py-0.5 text-xs text-white/80"
          aria-hidden="true"
        >
          {labels.tapToContinue}
        </span>
      {/if}
    {/if}
  </div>

  <div class="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section aria-labelledby={`${uid}-volume`} class={`${panelClass} p-4 sm:p-5`}>
      <h2 id={`${uid}-volume`} class={`${panelHeadingClass} mb-2`}>{labels.volume}</h2>
      {#each volumeSliders as slider (slider.label)}
        <label
          class="grid min-h-11 grid-cols-[minmax(4rem,max-content)_minmax(0,1fr)_3rem] items-center gap-3"
        >
          <span class="text-sm text-(--archive-text-default)">{slider.label}</span>
          <input
            type="range"
            class={`range range-primary range-sm w-full ${focusRing}`}
            min="0"
            max="1"
            step="0.05"
            aria-valuetext={percent(slider.get())}
            bind:value={slider.get, slider.set}
            oninput={applyVolume}
          />
          <span
            class="text-end text-sm text-(--archive-text-muted) tabular-nums"
            aria-hidden="true"
          >
            {percent(slider.get())}
          </span>
        </label>
      {/each}
    </section>
    <section aria-labelledby={`${uid}-playback`} class={`${panelClass} p-4 sm:p-5`}>
      <h2 id={`${uid}-playback`} class={`${panelHeadingClass} mb-2`}>{labels.playback}</h2>
      <label class="flex min-h-11 items-center justify-between gap-3">
        <span class="text-sm font-semibold text-(--archive-text-default)">
          {labels.textAnimation}
        </span>
        <input
          type="checkbox"
          class={`toggle toggle-primary ${focusRing}`}
          bind:checked={textAnimation}
          onchange={() => session?.setTextAnimation(textAnimation)}
        />
      </label>
      {#if reloadable}
        <button
          type="button"
          class={`btn mt-2 min-h-11 w-full rounded-xl border-(--archive-border-subtle) bg-transparent btn-outline ${focusRing}`}
          onclick={() => onReload?.()}
        >
          <Icon icon="mdi:reload" class="size-4" aria-hidden="true" />
          {labels.reload}
        </button>
      {/if}
    </section>
  </div>

  {#if warnings.length > 0}
    <details class={`collapse collapse-arrow ${panelClass}`}>
      <summary
        class={`collapse-title min-h-11 text-sm font-semibold text-(--archive-text-strong) ${focusRing}`}
      >
        <span class="badge badge-warning badge-sm me-2">{warnings.length}</span>
        {labels.warnings}
      </summary>
      <div class="collapse-content">
        <ul class="flex list-disc flex-col gap-1 ps-5 text-xs text-(--archive-text-muted)">
          {#each warnings as warning (warning)}
            <li class="break-all">{warning}</li>
          {/each}
        </ul>
      </div>
    </details>
  {/if}
</div>
