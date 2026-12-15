// Mirrors Reborn's src/app.d.ts: Reborn's loads and hooks helpers run in this build and read
// these `App.Locals` fields. Keep the two in step.
import type { ComicItem } from "#lib/domain/comic.js";
import type { StampItem } from "#lib/domain/stamp.js";

declare global {
  /** `paths.base` of this build (`CLASSIC_BASE_PATH`), set by classic/vite.config.ts. */
  const __CLASSIC_BASE_PATH__: string;
  /** SvelteKit's `appDir` of this build (`CLASSIC_APP_DIR`), set by classic/vite.config.ts. */
  const __CLASSIC_APP_DIR__: string;

  namespace App {
    interface Locals {
      /** Set by a load whose response must not be cached; see `#lib/server/page-cache.js`. */
      pageCache?: "skip";
      /**
       * Set by `handle`: whether the edge may cache this request's response, so loads hold for
       * a complete render; see `isPageCacheEligible` in `#lib/server/page-cache.js`.
       */
      pageCacheEligible?: boolean;
      /** Set by `handle`: when the request started, so the page-cache hold is one budget. */
      requestStartedAt?: number;
    }
    interface PageData {}
    interface PageState {
      stampPreview?: { catalogueKey: string; stamp: StampItem };
      comicPreview?: { catalogueKey: string; comic: ComicItem };
    }
    interface Platform {}
  }
}

export {};
