// The top level's people (`/api/supporters/top`), asked once per page load for Special thanks.

import type { Supporter } from "#lib/supporters.js";

class TopSupportersStore {
  people = $state.raw<readonly Supporter[]>([]);
  #asked = false;

  load(fetcher: typeof fetch = fetch): void {
    if (this.#asked) return;
    this.#asked = true;
    fetcher("/api/supporters/top")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { people?: readonly Supporter[] } | null) => {
        if (Array.isArray(body?.people)) this.people = body.people;
      })
      .catch(() => {});
  }
}

export const topSupportersStore = new TopSupportersStore();
