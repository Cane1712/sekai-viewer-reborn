// One-time tips (DESIGN.md › Onboarding): each shows until the visitor dismisses it or does what
// it explains, then never again in this browser. The seen ids live in localStorage.
import { browser } from "$app/env";

export const TIPS_STORAGE_KEY = "neo_tips_seen";

export type TipId = "clears";

const read = (): readonly string[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TIPS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
};

class Tips {
  /** null on the server: no tip renders there, so the page hydrates without one. */
  #seen = $state<readonly string[] | null>(browser ? read() : null);

  shows(id: TipId): boolean {
    return this.#seen !== null && !this.#seen.includes(id);
  }

  dismiss(id: TipId): void {
    if (this.#seen === null || this.#seen.includes(id)) return;
    this.#seen = [...this.#seen, id];
    try {
      localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify(this.#seen));
    } catch {
      // Private mode or full storage: the tip stays gone for this visit.
    }
  }
}

export const tips = new Tips();
