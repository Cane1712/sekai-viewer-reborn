// The visitor's country (`/api/visitor/country`), asked once per browser session and kept in
// sessionStorage; null until it answers or where it can't say. Only the donation order uses it.

const KEY = "neo_country";

class VisitorCountry {
  current = $state<string | null>(null);
  #asked = false;

  /** In the browser: reads the session's answer, or asks once. */
  load(fetcher: typeof fetch = fetch): void {
    if (this.#asked) return;
    this.#asked = true;
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved !== null) {
        this.current = saved || null;
        return;
      }
    } catch {
      // Storage blocked: ask every page load.
    }
    fetcher("/api/visitor/country")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { country?: unknown } | null) => {
        const country = typeof body?.country === "string" ? body.country : null;
        this.current = country;
        try {
          sessionStorage.setItem(KEY, country ?? "");
        } catch {
          // Storage blocked.
        }
      })
      .catch(() => {});
  }

  /** Mainland China (Hong Kong, Macau and Taiwan have their own codes). */
  get china(): boolean {
    return this.current === "CN";
  }
}

export const visitorCountry = new VisitorCountry();
