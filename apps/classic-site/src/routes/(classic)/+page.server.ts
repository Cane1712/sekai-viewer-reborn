import { load as rebornLoad } from "#content/routes/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/$types.js";
import {
  failedLoadFallback,
  holdForPageCache,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import { loadMultiPlayVersions, type MultiPlayVersions } from "#classic/server/home-versions.js";
import { getPageCacheHoldMsLeft } from "#classic/server/request.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

// The extras stream and never reject. They start before Reborn's load so they run while it
// holds for its own data, and the page is cached only when they loaded too.
export const load: PageServerLoad = async (event) => {
  const { locals } = event;
  // The Version Info table has a row for every region, as Reborn's versions do.
  const multiPlayVersions = loadMultiPlayVersions(event.fetch, () => skipPageCache(locals)).catch(
    (): MultiPlayVersions => failedLoadFallback(locals, {})
  );
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  await holdForPageCache(locals, [multiPlayVersions], undefined, getPageCacheHoldMsLeft(locals));
  return { ...reborn, multiPlayVersions };
};
