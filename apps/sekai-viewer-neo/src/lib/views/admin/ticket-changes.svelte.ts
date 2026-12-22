// What an admin did to tickets on this page. A ticket can be in two lists at once (not delivered,
// and found): both rows read it from here.
import { SvelteMap } from "svelte/reactivity";

type Change = {
  readonly revoked: boolean;
  /** The code made last, which cannot be read again. */
  readonly code: string;
};

const unchanged: Change = { revoked: false, code: "" };

export class TicketChanges {
  readonly #changes = new SvelteMap<string, Change>();

  of(id: string): Change {
    return this.#changes.get(id) ?? unchanged;
  }

  setCode(id: string, code: string): void {
    // The answer can come after the ticket was taken back in the other row.
    if (this.of(id).revoked) return;
    this.#changes.set(id, { revoked: false, code });
  }

  revoke(id: string): void {
    this.#changes.set(id, { revoked: true, code: "" });
  }

  clear(): void {
    this.#changes.clear();
  }
}
