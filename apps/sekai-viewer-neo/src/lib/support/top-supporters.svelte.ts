// The top tier's names (`/api/supporters/top`), asked once per page load for Special thanks.

import type { TopSupporters } from "#lib/supporters.js";

class TopSupportersStore {
  current = $state<TopSupporters | null>(null);
  #asked = false;

  load(fetcher: typeof fetch = fetch): void {
    if (this.#asked) return;
    this.#asked = true;
    fetcher("/api/supporters/top")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: TopSupporters | null) => {
        this.current = body && Array.isArray(body.names) ? body : null;
      })
      .catch(() => {});
  }
}

export const topSupportersStore = new TopSupportersStore();
