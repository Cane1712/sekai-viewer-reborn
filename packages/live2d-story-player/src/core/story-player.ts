export type StoryPlayerState =
  "idle" | "loading" | "ready" | "playing" | "finished" | "error" | "destroyed";

export interface StoryPlayerSnapshot {
  state: StoryPlayerState;
  error: Error | null;
  generation: number;
}

/** One spoken line the story has already reached. */
export interface StoryDialogueLine {
  speaker: string;
  text: string;
  /** Secondary text from the host's text policy, when it supplies one. */
  translatedText: string | null;
}

export interface StoryPlayerRuntime {
  /** Advances from the current checkpoint and reports the resulting state. */
  nextStep(): Promise<"ready" | "finished">;
  /** Silently rewinds to the preceding checkpoint. */
  prevStep(): Promise<"ready">;
  /** Silently rewinds to the first checkpoint of the story. */
  restart(): Promise<"ready">;
  readonly canGoBack: boolean;
  /** Every spoken line reached so far, in story order; follows rewinds. */
  dialogueLog?(): StoryDialogueLine[];
  /** Shows or hides the dialog box and captions so the stage stays visible. */
  setUiVisible?(visible: boolean): void;
  /** False while playback is parked on an explicit user choice. */
  readonly canAutoplay?: boolean;
  /**
   * How long Auto waits after the part that just played before it goes on, in ms; a promise
   * when the runtime first waits for the stage to settle. Without it Auto waits the player's
   * `autoplayDelayMs`.
   */
  autoplayDelayMs?(): number | Promise<number>;
  /**
   * The game's skip mode (fast-forward): animations run faster, text shows at once, delays and
   * voices are skipped and choices are taken by themselves.
   */
  setFastForward?(enabled: boolean): void;
  /** Plays the rest of the story silently to its end and reports "finished". */
  skipToEnd?(): Promise<"ready" | "finished">;
  abort(): void;
  setVolume(volume: { voiceVolume?: number; bgmVolume?: number; seVolume?: number }): void;
  setTextAnimation(enabled: boolean): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

export interface StoryPlayer {
  readonly state: StoryPlayerState;
  readonly error: Error | null;
  readonly generation: number;
  subscribe(listener: (snapshot: StoryPlayerSnapshot) => void): () => void;
  /** Loads once; concurrent calls share the same promise. */
  load(): Promise<void>;
  /** Starts a new load generation, aborting and disposing the prior attempt. */
  retry(): Promise<void>;
  nextStep(): Promise<void>;
  readonly canGoBack: boolean;
  prevStep(): Promise<void>;
  restart(): Promise<void>;
  /** Spoken lines reached so far; empty before the runtime is ready. */
  dialogueLog(): StoryDialogueLine[];
  abort(): void;
  setAutoplay(enabled: boolean): void;
  /**
   * Skip mode: while on, the player goes on by itself right after each part (no Auto delay),
   * and turning it on finishes the running part at once.
   */
  setFastForward(enabled: boolean): void;
  /** Ends the story at once: the rest plays silently and the state becomes "finished". */
  skipToEnd(): Promise<void>;
  setVolume(volume: { voiceVolume?: number; bgmVolume?: number; seVolume?: number }): void;
  setTextAnimation(enabled: boolean): void;
  setUiVisible(visible: boolean): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

export interface CreateStoryPlayerOptions {
  initialize: (signal: AbortSignal, generation: number) => Promise<StoryPlayerRuntime>;
  autoplay?: boolean;
  autoplayDelayMs?: number;
  onStateChange?: (snapshot: StoryPlayerSnapshot) => void;
}

type StoryPlayerVolume = Parameters<StoryPlayerRuntime["setVolume"]>[0];

const DEFAULT_AUTOPLAY_DELAY_MS = 1500;

const toError = (reason: unknown): Error =>
  reason instanceof Error ? reason : new Error(String(reason));

const createAbortError = (): Error => {
  const error = new Error("Story player load was aborted");
  error.name = "AbortError";
  return error;
};

const getAbortError = (signal: AbortSignal): Error =>
  signal.reason instanceof Error ? signal.reason : createAbortError();

const waitForAbort = <T>(operation: Promise<T>, signal: AbortSignal): Promise<T> => {
  if (signal.aborted) return Promise.reject(getAbortError(signal));

  return new Promise<T>((resolve, reject) => {
    const cleanup = (): void => signal.removeEventListener("abort", onAbort);
    const onAbort = (): void => {
      cleanup();
      reject(getAbortError(signal));
    };

    signal.addEventListener("abort", onAbort, { once: true });
    void operation.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (reason: unknown) => {
        cleanup();
        reject(reason);
      }
    );
  });
};

export const createStoryPlayer = (options: CreateStoryPlayerOptions): StoryPlayer => {
  let state: StoryPlayerState = "idle";
  let error: Error | null = null;
  let generation = 0;
  let runtime: StoryPlayerRuntime | null = null;
  let loadController: AbortController | null = null;
  let loadPromise: Promise<void> | null = null;
  let autoplay = options.autoplay ?? false;
  let autoplayTimer: ReturnType<typeof setTimeout> | null = null;
  /** The runtime is working out the Auto delay (`autoplayDelayMs`). */
  let autoplayPending = false;
  let autoplayRevision = 0;
  let fastForward = false;
  let pendingVolume: StoryPlayerVolume = {};
  let pendingTextAnimation: boolean | undefined;
  let pendingUiVisible: boolean | undefined;
  let pendingResize: { width: number; height: number } | null = null;
  let destroyed = false;
  const listeners = new Set<(snapshot: StoryPlayerSnapshot) => void>();
  const disposedRuntimes = new WeakSet<StoryPlayerRuntime>();

  const snapshot = (): StoryPlayerSnapshot => ({ state, error, generation });

  const notifyListener = (listener: (value: StoryPlayerSnapshot) => void): void => {
    try {
      listener(snapshot());
    } catch {
      // Consumer callbacks must not corrupt the player lifecycle.
    }
  };

  const setState = (nextState: StoryPlayerState, nextError: Error | null = null): void => {
    if (destroyed && nextState !== "destroyed") return;
    state = nextState;
    error = nextError;
    const current = snapshot();
    const currentListeners = [...listeners];
    try {
      options.onStateChange?.(current);
    } catch {
      // State observers are outside the lifecycle's failure boundary.
    }
    for (const listener of currentListeners) {
      if (listeners.has(listener)) notifyListener(listener);
    }
  };

  const abortRuntime = (value: StoryPlayerRuntime): void => {
    try {
      value.abort();
    } catch {
      // Continue teardown even if an adapter cannot abort cleanly.
    }
  };

  const disposeRuntime = (value: StoryPlayerRuntime): void => {
    if (disposedRuntimes.has(value)) return;
    disposedRuntimes.add(value);
    try {
      value.destroy();
    } catch {
      // Continue cleanup even when an adapter's teardown fails.
    }
  };

  const clearAutoplayTimer = (): void => {
    autoplayRevision += 1;
    autoplayPending = false;
    if (autoplayTimer === null) return;
    clearTimeout(autoplayTimer);
    autoplayTimer = null;
  };

  const currentRuntime = (): StoryPlayerRuntime | null =>
    state === "error" || state === "destroyed" ? null : runtime;

  const startAutoplayTimer = (delayMs: number): void => {
    autoplayTimer = setTimeout(
      () => {
        autoplayTimer = null;
        void player.nextStep().catch(() => undefined);
      },
      Math.max(0, Number.isFinite(delayMs) ? delayMs : 0)
    );
  };

  const scheduleAutoplay = (): void => {
    const activeRuntime = runtime;
    if (
      !(autoplay || fastForward) ||
      destroyed ||
      state !== "ready" ||
      !activeRuntime ||
      activeRuntime.canAutoplay === false ||
      autoplayTimer !== null ||
      autoplayPending
    ) {
      return;
    }
    const fallback = options.autoplayDelayMs ?? DEFAULT_AUTOPLAY_DELAY_MS;
    if (fastForward) {
      startAutoplayTimer(0);
      return;
    }
    let delay: number | Promise<number>;
    try {
      delay = activeRuntime.autoplayDelayMs?.() ?? fallback;
    } catch {
      delay = fallback;
    }
    if (typeof delay === "number") {
      startAutoplayTimer(delay);
      return;
    }
    // The runtime first waits for the stage; anything that clears Auto meanwhile cancels it.
    const revision = autoplayRevision;
    autoplayPending = true;
    void delay
      .catch(() => fallback)
      .then((delayMs) => {
        if (revision !== autoplayRevision) return;
        autoplayPending = false;
        if (
          (autoplay || fastForward) &&
          !destroyed &&
          state === "ready" &&
          runtime === activeRuntime &&
          autoplayTimer === null
        ) {
          startAutoplayTimer(fastForward ? 0 : delayMs);
        }
      });
  };

  const invalidateLoad = (): void => {
    const controller = loadController;
    loadController = null;
    loadPromise = null;
    controller?.abort();
  };

  const isCurrentLoad = (attemptGeneration: number, controller: AbortController): boolean =>
    !destroyed && generation === attemptGeneration && loadController === controller;

  const applyPendingSettings = (activeRuntime: StoryPlayerRuntime): void => {
    if (Object.keys(pendingVolume).length > 0) activeRuntime.setVolume(pendingVolume);
    if (pendingTextAnimation !== undefined) {
      activeRuntime.setTextAnimation(pendingTextAnimation);
    }
    if (pendingUiVisible !== undefined) activeRuntime.setUiVisible?.(pendingUiVisible);
    if (pendingResize) activeRuntime.resize(pendingResize.width, pendingResize.height);
    if (fastForward) activeRuntime.setFastForward?.(true);
  };

  const setRuntimeError = (reason: unknown, failedRuntime: StoryPlayerRuntime): void => {
    if (runtime !== failedRuntime || destroyed) return;
    runtime = null;
    clearAutoplayTimer();
    abortRuntime(failedRuntime);
    disposeRuntime(failedRuntime);
    setState("error", toError(reason));
  };

  const runPlayback = async (
    operation: (activeRuntime: StoryPlayerRuntime) => Promise<"ready" | "finished">,
    startStates: readonly StoryPlayerState[] = ["ready"]
  ): Promise<void> => {
    const activeRuntime = currentRuntime();
    if (!activeRuntime || !startStates.includes(state)) return;

    clearAutoplayTimer();
    const activeAutoplayRevision = autoplayRevision;
    const activeGeneration = generation;
    setState("playing");
    try {
      const nextState = await operation(activeRuntime);
      if (destroyed || generation !== activeGeneration || runtime !== activeRuntime) return;
      setState(nextState);
      if (autoplayRevision === activeAutoplayRevision) scheduleAutoplay();
    } catch (reason) {
      if (destroyed || generation !== activeGeneration || runtime !== activeRuntime) return;
      setRuntimeError(reason, activeRuntime);
    }
  };

  const performLoad = async (
    attemptGeneration: number,
    controller: AbortController
  ): Promise<void> => {
    const initialization = Promise.resolve().then(() =>
      options.initialize(controller.signal, attemptGeneration)
    );
    void initialization.then(
      (loadedRuntime) => {
        if (!isCurrentLoad(attemptGeneration, controller)) disposeRuntime(loadedRuntime);
      },
      () => undefined
    );

    try {
      const loadedRuntime = await waitForAbort(initialization, controller.signal);
      if (!isCurrentLoad(attemptGeneration, controller)) {
        disposeRuntime(loadedRuntime);
        return;
      }

      try {
        applyPendingSettings(loadedRuntime);
      } catch (reason) {
        disposeRuntime(loadedRuntime);
        throw reason;
      }
      if (!isCurrentLoad(attemptGeneration, controller)) {
        disposeRuntime(loadedRuntime);
        return;
      }

      runtime = loadedRuntime;
      const activeAutoplayRevision = autoplayRevision;
      setState("ready");
      if (
        isCurrentLoad(attemptGeneration, controller) &&
        runtime === loadedRuntime &&
        state === "ready" &&
        autoplayRevision === activeAutoplayRevision
      ) {
        scheduleAutoplay();
      }
    } catch (reason) {
      if (!isCurrentLoad(attemptGeneration, controller)) return;
      if (controller.signal.aborted) {
        setState("idle");
        return;
      }

      const failedRuntime = runtime;
      if (failedRuntime) {
        runtime = null;
        abortRuntime(failedRuntime);
        disposeRuntime(failedRuntime);
      }
      clearAutoplayTimer();
      const nextError = toError(reason);
      setState("error", nextError);
      throw nextError;
    } finally {
      if (loadController === controller) {
        loadController = null;
        loadPromise = null;
      }
    }
  };

  const player: StoryPlayer = {
    get state(): StoryPlayerState {
      return state;
    },
    get error(): Error | null {
      return error;
    },
    get generation(): number {
      return generation;
    },
    subscribe: (listener): (() => void) => {
      if (destroyed) {
        notifyListener(listener);
        return () => undefined;
      }
      listeners.add(listener);
      notifyListener(listener);
      return () => listeners.delete(listener);
    },
    load: (): Promise<void> => {
      if (
        destroyed ||
        state === "destroyed" ||
        state === "ready" ||
        state === "playing" ||
        state === "finished"
      ) {
        return Promise.resolve();
      }
      if (state === "loading" && loadPromise) return loadPromise;
      if (state === "error") {
        const failed = Promise.reject(error ?? new Error("Story player failed to load"));
        void failed.catch(() => undefined);
        return failed;
      }

      const attemptGeneration = ++generation;
      const controller = new AbortController();
      let resolveAttempt!: () => void;
      let rejectAttempt!: (reason: unknown) => void;
      const attempt = new Promise<void>((resolve, reject) => {
        resolveAttempt = resolve;
        rejectAttempt = reject;
      });
      void attempt.catch(() => undefined);
      loadController = controller;
      loadPromise = attempt;
      setState("loading");

      if (isCurrentLoad(attemptGeneration, controller)) {
        void performLoad(attemptGeneration, controller).then(resolveAttempt, rejectAttempt);
      } else {
        resolveAttempt();
      }
      return attempt;
    },
    retry: (): Promise<void> => {
      if (destroyed) return Promise.resolve();
      clearAutoplayTimer();
      invalidateLoad();
      const previousRuntime = runtime;
      runtime = null;
      if (previousRuntime) {
        abortRuntime(previousRuntime);
        disposeRuntime(previousRuntime);
      }
      setState("idle");
      return player.load();
    },
    nextStep: (): Promise<void> => runPlayback((activeRuntime) => activeRuntime.nextStep()),
    get canGoBack(): boolean {
      return runtime?.canGoBack ?? false;
    },
    // Rewinding is also valid once the story has finished.
    prevStep: (): Promise<void> =>
      runPlayback((activeRuntime) => activeRuntime.prevStep(), ["ready", "finished"]),
    restart: (): Promise<void> =>
      runPlayback((activeRuntime) => activeRuntime.restart(), ["ready", "finished"]),
    dialogueLog: (): StoryDialogueLine[] => runtime?.dialogueLog?.() ?? [],
    abort: (): void => {
      if (destroyed) return;
      clearAutoplayTimer();
      if (state === "loading" && loadController) {
        invalidateLoad();
        setState("idle");
        return;
      }
      if (runtime) abortRuntime(runtime);
    },
    setAutoplay: (enabled: boolean): void => {
      autoplay = enabled;
      if (!enabled) clearAutoplayTimer();
      else scheduleAutoplay();
    },
    setFastForward: (enabled: boolean): void => {
      if (destroyed || fastForward === enabled) return;
      fastForward = enabled;
      currentRuntime()?.setFastForward?.(enabled);
      if (state === "playing") {
        // The running part ends at once; the player then goes on by itself.
        if (enabled && runtime) abortRuntime(runtime);
        return;
      }
      clearAutoplayTimer();
      scheduleAutoplay();
    },
    skipToEnd: (): Promise<void> =>
      runPlayback((activeRuntime) =>
        activeRuntime.skipToEnd ? activeRuntime.skipToEnd() : Promise.resolve("ready" as const)
      ),
    setVolume: (volume): void => {
      pendingVolume = { ...pendingVolume, ...volume };
      currentRuntime()?.setVolume(volume);
    },
    setTextAnimation: (enabled): void => {
      pendingTextAnimation = enabled;
      currentRuntime()?.setTextAnimation(enabled);
    },
    setUiVisible: (visible): void => {
      pendingUiVisible = visible;
      currentRuntime()?.setUiVisible?.(visible);
    },
    resize: (width, height): void => {
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
      pendingResize = { width, height };
      currentRuntime()?.resize(width, height);
    },
    destroy: (): void => {
      if (destroyed) return;
      destroyed = true;
      clearAutoplayTimer();
      invalidateLoad();
      const activeRuntime = runtime;
      runtime = null;
      if (activeRuntime) {
        abortRuntime(activeRuntime);
        disposeRuntime(activeRuntime);
      }
      setState("destroyed");
      listeners.clear();
    }
  };

  return player;
};
