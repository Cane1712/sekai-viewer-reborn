import type { LayerEntry } from "#lib/layers/layers.js";

declare global {
  interface Window {
    /** Reloads past the edge when `reason` is a failed build-file load (src/app.html ›
     * #neo-build-skew). True when it reloads now or after a wait. */
    neoReloadForNewBuild?: (reason: unknown) => boolean;
    /** True once the root layout runs in the browser. */
    neoStarted?: boolean;
  }
  namespace App {
    interface Error {
      /** Correlation id of an unexpected server error, matching its server log entry. */
      errorId?: string;
    }
    interface Locals {
      /** "skip": a fallback rendered for a failed request; the edge must not keep the answer. */
      edgeCache?: "skip";
    }
    interface PageData {}
    interface PageState {
      /** The open layers, bottom first (see src/lib/layers). Absent: no layer is open. */
      layers?: LayerEntry[];
      /** The URL of the page under the layers, when a content layer changed the address. */
      base?: string;
    }
    interface Platform {}
  }
}

export {};
