// A notistack-like snackbar queue that `ClassicShell` creates per app tree. Enqueue only from the
// browser: the queue lives in component context, never in module state shared across requests.
import { createContext } from "svelte";

export type SnackbarVariant = "default" | "success" | "error" | "warning" | "info";

export type SnackbarAction = {
  readonly label: string;
  readonly onClick: () => void;
};

export type SnackbarOptions = {
  readonly variant?: SnackbarVariant;
  /** Milliseconds before it closes on its own; `null` keeps it until closed. Default 5000. */
  readonly autoHideDuration?: number | null;
  readonly action?: SnackbarAction;
  /** Shows a close button with this accessible label. */
  readonly closeLabel?: string;
};

export type Snackbar = {
  readonly id: number;
  readonly message: string;
  readonly variant: SnackbarVariant;
  readonly autoHideDuration: number | null;
  readonly action?: SnackbarAction;
  readonly closeLabel?: string;
};

export class SnackbarQueue {
  /** Visible snackbars, oldest first. */
  items = $state<Snackbar[]>([]);
  readonly maxSnack: number;
  #nextId = 1;
  // Timer handles only; nothing renders from this map.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  #timers = new Map<number, ReturnType<typeof setTimeout>>();

  constructor(maxSnack = 3) {
    this.maxSnack = maxSnack;
  }

  /** Shows a message; returns its id for `close`. The oldest one leaves past `maxSnack`. */
  enqueue = (message: string, options: SnackbarOptions = {}): number => {
    const id = this.#nextId++;
    const snackbar: Snackbar = {
      id,
      message,
      variant: options.variant ?? "default",
      autoHideDuration: options.autoHideDuration === undefined ? 5000 : options.autoHideDuration,
      ...(options.action ? { action: options.action } : {}),
      ...(options.closeLabel ? { closeLabel: options.closeLabel } : {})
    };
    const next = [...this.items, snackbar];
    while (next.length > this.maxSnack) {
      const removed = next.shift();
      if (removed) this.#clearTimer(removed.id);
    }
    this.items = next;
    if (snackbar.autoHideDuration !== null) {
      this.#timers.set(
        id,
        setTimeout(() => this.close(id), snackbar.autoHideDuration)
      );
    }
    return id;
  };

  close = (id: number): void => {
    this.#clearTimer(id);
    this.items = this.items.filter((item) => item.id !== id);
  };

  closeAll = (): void => {
    for (const id of this.#timers.keys()) this.#clearTimer(id);
    this.items = [];
  };

  #clearTimer(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
  }
}

export const [getSnackbars, setSnackbars] = createContext<SnackbarQueue>();
