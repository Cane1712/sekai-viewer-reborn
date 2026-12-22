// A row of My support that works in place (LinkRow, TicketRow, RedeemRow): the step it shows, one
// request at a time with what went wrong, and where the focus goes.
import { tick } from "svelte";
import { problemKey, problemOf } from "#lib/account/supporter.svelte.js";

/**
 * Whether the focus is nowhere, in `row` or on what holds it, such as the sheet (Safari does not
 * focus a pressed button): never take it from another control.
 */
export const focusIsFree = (row?: HTMLElement | null): boolean => {
  const focused = document.activeElement;
  if (!focused || focused === document.body) return true;
  return !!row && (row.contains(focused) || focused.contains(row));
};

export class RowSteps<Step extends string> {
  /** What the row shows under its name. */
  step = $state() as Step;
  busy = $state(false);
  /** The text that says what went wrong. */
  problem = $state<string | null>(null);
  readonly #row: () => HTMLElement | undefined;

  constructor(first: Step, row: () => HTMLElement | undefined) {
    this.step = first;
    this.#row = row;
  }

  /** Shows a step with the focus on its first control, or on the one `focus` selects. */
  async show(next: Step, focus = "input, button"): Promise<void> {
    const free = focusIsFree(this.#row());
    this.step = next;
    this.problem = null;
    await tick();
    if (free) this.#row()?.querySelector<HTMLElement>(focus)?.focus();
  }

  /** Closes a step without doing it, with the focus on the control that opened it (`data-step`). */
  cancel(first: Step): Promise<void> {
    return this.show(first, `[data-step="${this.step}"]`);
  }

  /**
   * Runs one request at a time, then `done`. A failure is said under the row (`failed`, or what
   * sekai-api's code means, or `other`), with the focus back on the control that asked: it was
   * disabled meanwhile.
   */
  async run(
    ask: () => Promise<void>,
    done: () => unknown,
    { failed, other }: { failed?: string; other?: string } = {}
  ): Promise<void> {
    if (this.busy) return;
    const asked = document.activeElement;
    this.busy = true;
    this.problem = null;
    try {
      await ask();
    } catch (error) {
      this.problem = failed ?? problemKey(problemOf(error), other);
    }
    this.busy = false;
    if (this.problem === null) {
      await done();
      return;
    }
    await tick();
    if (focusIsFree(this.#row()) && asked instanceof HTMLElement && this.#row()?.contains(asked)) {
      asked.focus();
    }
  }
}
