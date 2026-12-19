import type { LayerEntry } from "#lib/layers/layers.js";

declare global {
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
