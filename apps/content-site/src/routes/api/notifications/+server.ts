import { loadGlobalNotices } from "#lib/server/notifications.js";
import {
  getEdgeCacheHeaders,
  isPageCacheEnabled,
  NO_STORE_CONTROL
} from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

// The root layout loads the global notices in the browser once per page load, so pages need no
// server request to sekai-api. The body keeps the sekai-api envelope so the browser reads it
// with the shared `fetchGlobalNotices` (base URL `/api`); a failed upstream answers an empty
// list. The answer is the same for every visitor, so with `PAGE_CACHE` on the edge keeps a
// successful one briefly; a failed one, or any answer with the switch off, is not kept.
export const GET: RequestHandler = async ({ fetch }) => {
  const { notices, failed } = await loadGlobalNotices(fetch);
  return Response.json(
    { status: "success", data: notices },
    {
      headers:
        isPageCacheEnabled() && !failed
          ? getEdgeCacheHeaders("notices")
          : { "cache-control": NO_STORE_CONTROL }
    }
  );
};
