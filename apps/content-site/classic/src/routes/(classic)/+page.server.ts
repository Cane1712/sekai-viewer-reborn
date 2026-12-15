import { load as rebornLoad } from "#reborn-routes/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/$types.js";
import { failedLoadFallback, holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";
import { loadAnnouncementList } from "#classic/server/announcements.js";
import { loadMultiPlayVersions, type MultiPlayVersions } from "#classic/server/home-versions.js";
import { getPageCacheHoldMsLeft } from "#classic/server/request.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

/** The home widget lists the newest ten announcements. */
const HOME_ANNOUNCEMENT_COUNT = 10;

// The extras stream and never reject. They start before Reborn's load so they run while it
// holds for its own data, and the page is cached only when they loaded too. The announcements
// are the English list for every visitor, so the page stays the same for everyone.
export const load: PageServerLoad = async (event) => {
  const { locals } = event;
  // The Version Info table has a row for every region, as Reborn's versions do.
  const multiPlayVersions = loadMultiPlayVersions(event.fetch, () => skipPageCache(locals)).catch(
    (): MultiPlayVersions => failedLoadFallback(locals, {})
  );
  const announcements = loadAnnouncementList({ uiLocale: "en", limit: HOME_ANNOUNCEMENT_COUNT });
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  await holdForPageCache(
    locals,
    [multiPlayVersions, announcements],
    undefined,
    getPageCacheHoldMsLeft(locals)
  );
  return { ...reborn, multiPlayVersions, announcements };
};
