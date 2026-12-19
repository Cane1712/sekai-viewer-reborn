// How a classic component loads a composed `/img` picture: a picture that fails is requested once
// more, at the same URL, after `COMPOSED_RETRY_DELAY_MS` (a busy renderer answers 503); a second
// failure draws the layers. The state belongs to one URL, so a component showing another picture
// starts afresh.

export const COMPOSED_RETRY_DELAY_MS = 1200;

type PictureState = { src: string; attempt: number; failed: boolean };

export class ComposedPictureLoad {
  readonly #getSrc: () => string | null;
  #state = $state<PictureState | null>(null);
  #timer: ReturnType<typeof setTimeout> | undefined;
  #waiting = $state(false);

  /** Call while a component initialises; `getSrc` gives the composed URL, or null for none. */
  constructor(getSrc: () => string | null) {
    this.#getSrc = getSrc;
    $effect(() => {
      getSrc();
      // A pending retry belongs to the URL that failed.
      return () => this.#clearTimer();
    });
  }

  #current(): PictureState | null {
    const src = this.#getSrc();
    return src !== null && this.#state?.src === src ? this.#state : null;
  }

  /** The URL to draw, or null to draw the layers. */
  get src(): string | null {
    const src = this.#getSrc();
    return src && !this.#current()?.failed ? src : null;
  }

  /** Changes when the picture is requested again; key the `<img>` on it. */
  get attempt(): number {
    return this.#current()?.attempt ?? 0;
  }

  /** True while a failed picture waits to be requested again; hide it meanwhile. */
  get waiting(): boolean {
    return this.#waiting;
  }

  /** The `error` of an `<img>`; `failedSrc` is the URL that element requested. */
  fail(failedSrc: string | null): void {
    const src = this.#getSrc();
    if (src === null || failedSrc !== src || this.#timer !== undefined) return;
    const current = this.#current() ?? { src, attempt: 0, failed: false };
    if (current.attempt > 0) {
      this.#state = { ...current, failed: true };
      return;
    }
    this.#state = current;
    this.#waiting = true;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#waiting = false;
      if (this.#getSrc() === src) this.#state = { src, attempt: 1, failed: false };
    }, COMPOSED_RETRY_DELAY_MS);
  }

  #clearTimer(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#waiting = false;
  }
}

/** The URL an `<img>` requested, from its `error` event. */
export const requestedSrc = (event: Event): string | null =>
  event.currentTarget instanceof HTMLImageElement ? event.currentTarget.getAttribute("src") : null;
