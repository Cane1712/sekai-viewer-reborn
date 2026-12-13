import type { ComicItem } from "#lib/domain/comic.js";
import type { StampItem } from "#lib/domain/stamp.js";

declare global {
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
