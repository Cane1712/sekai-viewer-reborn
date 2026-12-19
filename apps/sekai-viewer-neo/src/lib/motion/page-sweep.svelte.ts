// The page-change wipe's timeline (DESIGN.md › Motion › Page changes). The panel starts covering
// the content area the moment a navigation starts, holds while the next page loads (showing
// that it waits once loading takes a while), and sweeps off once the new page is in place.
import type { NavDirection } from "./page-transition.js";

/**
 * `--dur-wipe` at speed 1: covering takes 40 % of it, leaving 42 %. However fast the next page
 * is, the panel holds for half of it (240 ms) so its name can be read: it never just flashes.
 */
export const WIPE_MS = 480;
const COVER = 0.4;
const HOLD = 0.5;
const EXIT = 0.42;
/** After covering, how long loading may take before the panel shows that it waits. */
export const WAIT_AFTER_MS = 350;
/** A navigation that never reports its end still uncovers the page after this long. */
export const MAX_COVER_MS = 15_000;

export type SweepPhase = "cover" | "wait" | "exit";
export type SweepView = { id: number; label: string; dir: NavDirection; phase: SweepPhase };

export class PageSweepTimeline {
  current = $state<SweepView | null>(null);

  #scale: () => number;
  #id = 0;
  #coverEnd = 0;
  #covered: Promise<void> = Promise.resolve();
  #timers: ReturnType<typeof setTimeout>[] = [];

  constructor(scale: () => number) {
    this.#scale = scale;
  }

  /** Whether the panel covers (or is covering) the content area. */
  get covering(): boolean {
    return this.current !== null && this.current.phase !== "exit";
  }

  /** A navigation started: cover the content area, or retarget a panel that already covers it. */
  start(label: string, dir: NavDirection): void {
    const sweep = this.current;
    this.#clear();
    if (sweep && sweep.phase !== "exit") {
      sweep.label = label;
      this.#watch(Math.max(0, this.#coverEnd - Date.now()));
      return;
    }
    const cover = WIPE_MS * COVER * this.#scale();
    this.current = { id: ++this.#id, label, dir, phase: "cover" };
    this.#coverEnd = Date.now() + cover;
    // Not cleared by a later start or end: whoever awaits it must go on.
    this.#covered = new Promise((resolve) => setTimeout(resolve, cover));
    this.#watch(cover);
  }

  /** Resolves once the panel covers the content area, so the pages can swap unseen. */
  covered(): Promise<void> {
    return this.#covered;
  }

  /** The navigation ended (or was cancelled): after a short hold, the panel sweeps off. */
  end(): void {
    const sweep = this.current;
    if (!sweep || sweep.phase === "exit") return;
    this.#clear();
    const scale = this.#scale();
    const hold = Math.max(0, this.#coverEnd + WIPE_MS * HOLD * scale - Date.now());
    this.#after(hold, () => {
      sweep.phase = "exit";
      this.#after(WIPE_MS * EXIT * scale, () => {
        if (this.current?.id === sweep.id) this.current = null;
      });
    });
  }

  /** Shows the wait once loading runs long; gives up covering after `MAX_COVER_MS`. */
  #watch(untilCovered: number): void {
    this.#after(untilCovered + WAIT_AFTER_MS, () => {
      if (this.current?.phase === "cover") this.current.phase = "wait";
    });
    this.#after(MAX_COVER_MS, () => this.end());
  }

  #after(ms: number, run: () => void): void {
    this.#timers.push(setTimeout(run, ms));
  }

  #clear(): void {
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers = [];
  }
}
