// The text of a list's search, shared by the toolbar field (wide screens) and the filter panel
// field (phones), so both show what is typed and one debounce commits it.

export class ListSearch {
  readonly #value: () => string;
  readonly #onsearch: (value: string) => void;
  readonly #delay: number;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** What is typed; a new committed value replaces it. */
  text = $derived.by(() => this.#value());

  constructor(value: () => string, onsearch: (value: string) => void, delay = 500) {
    this.#value = value;
    this.#onsearch = onsearch;
    this.#delay = delay;
  }

  /** Reports the typed text now, if it differs from the committed value. */
  commit = (): void => {
    clearTimeout(this.#timer);
    const next = this.text.trim();
    if (next !== this.#value().trim()) this.#onsearch(next);
  };

  /** Restarts the debounce after a keystroke. */
  schedule = (): void => {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.commit, this.#delay);
  };

  /** Empties the field and reports it at once (the clear button). */
  clear = (): void => {
    this.text = "";
    this.commit();
  };

  /** Drops a pending report (the field unmounted). */
  cancel = (): void => {
    clearTimeout(this.#timer);
  };
}
