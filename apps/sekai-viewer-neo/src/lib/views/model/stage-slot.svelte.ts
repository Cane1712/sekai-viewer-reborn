// One stage of the model viewer: the model it shows, its motion and expression, and where the
// visitor moved it. The viewer shows one stage, or two side by side (Live2D and chibi); each
// loads its model while its host element is in the page and frees its Pixi app when the model
// changes or the host leaves (another view, the layer closed).

import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { ModelStage } from "./model-runtime.js";

type Loader<T> = (host: HTMLElement, target: T, signal: AbortSignal) => Promise<ModelStage>;
/** A stage's two tracks: the motion and, for Live2D, the expression over it. */
export type Track = "motion" | "expression";

/** How long a choice that could not load is reported. */
export const FAILED_NOTE_MS = 4000;

export class StageSlot<T> {
  stage = $state.raw<ModelStage | null>(null);
  status = $state<"idle" | "loading" | "ready" | "failed">("idle");
  /** Bumped by "Try again" to load the same model once more. */
  attempt = $state(0);
  motion = $state<string | null>(null);
  expression = $state<string | null>(null);
  /** The choice on each track whose file is still downloading (null: none). */
  loading = $state<Record<Track, string | null>>({ motion: null, expression: null });
  /** The track whose last choice could not load, for a few seconds. */
  failed = $state<Track | null>(null);
  /** The model's offset from the centre, in pixels (the zoom is the viewer's, for every stage). */
  offset = $state({ x: 0, y: 0 });

  readonly #load: Loader<T>;
  /** The latest choice on each track: an earlier one still downloading is left behind. */
  #requests: Record<Track, number> = { motion: 0, expression: 0 };
  /** What each track last started playing: a choice that fails goes back to it. */
  #playing: Record<Track, string | null> = { motion: null, expression: null };
  #failedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(load: Loader<T>) {
    this.#load = load;
  }

  /**
   * Loads `target` into the host element while it is attached (`{@attach}`), again when "Try
   * again" bumps `attempt`; `onready` plays the opening motion. Detaching, or another target,
   * aborts a load still running and destroys the stage.
   */
  attach(target: T | null, onready: (stage: ModelStage) => void): Attachment<HTMLElement> {
    return (host) => {
      void this.attempt;
      if (target === null) return;
      return untrack(() => this.#mount(host, target, onready));
    };
  }

  #mount(host: HTMLElement, target: T, onready: (stage: ModelStage) => void): () => void {
    const controller = new AbortController();
    let loaded: ModelStage | null = null;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => loaded?.resize());
    this.status = "loading";
    this.stage = null;
    this.#reset();
    this.#load(host, target, controller.signal)
      .then((ready) => {
        if (controller.signal.aborted) {
          ready.destroy();
          return;
        }
        loaded = ready;
        this.stage = ready;
        this.status = "ready";
        observer?.observe(host);
        onready(ready);
      })
      .catch(() => {
        if (!controller.signal.aborted) this.status = "failed";
      });
    return () => {
      controller.abort();
      observer?.disconnect();
      loaded?.destroy();
      loaded = null;
      this.stage = null;
      this.status = "idle";
      this.#reset();
    };
  }

  #reset(): void {
    this.motion = null;
    this.expression = null;
    this.loading = { motion: null, expression: null };
    this.#requests = {
      motion: this.#requests.motion + 1,
      expression: this.#requests.expression + 1
    };
    this.#playing = { motion: null, expression: null };
    this.#setFailed(null);
  }

  #setFailed(track: Track | null): void {
    clearTimeout(this.#failedTimer);
    this.failed = track;
    if (track !== null) this.#failedTimer = setTimeout(() => (this.failed = null), FAILED_NOTE_MS);
  }

  /**
   * Plays `name` on `track`: it is the current choice at once and `loading` while its file
   * downloads. Resolves false when it could not load (the track goes back to what played before
   * and `failed` says so); true once it plays, or when a later choice or another model took over.
   */
  async #play(track: Track, name: string): Promise<boolean> {
    const stage = this.stage;
    this[track] = name;
    this.#setFailed(null);
    if (stage === null) return true;
    const request = ++this.#requests[track];
    this.loading = { ...this.loading, [track]: name };
    const played = await (
      track === "motion" ? stage.playMotion(name) : stage.playExpression(name)
    ).catch(() => false);
    if (request !== this.#requests[track] || stage !== this.stage) return true;
    this.loading = { ...this.loading, [track]: null };
    if (played) {
      this.#playing[track] = name;
      return true;
    }
    this[track] = this.#playing[track];
    this.#setFailed(track);
    return false;
  }

  playMotion(name: string): Promise<boolean> {
    return this.#play("motion", name);
  }

  playExpression(name: string): Promise<boolean> {
    return this.#play("expression", name);
  }
}
