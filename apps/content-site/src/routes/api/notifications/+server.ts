import { loadGlobalNotices } from "#lib/server/notifications.js";
import { jsonForEdge, NO_STORE_CONTROL, skipPageCache } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

// The root layout loads the global notices in the browser once per page load, so pages need no
// server request to sekai-api. The body keeps the sekai-api envelope so the browser reads it
// with the shared `fetchGlobalNotices` (base URL `/api`); a failed upstream answers an empty
// list. The answer is the same for every visitor, so with `PAGE_CACHE` on the edge keeps a
// successful one briefly; a failed one, or any answer with the switch off, is not kept.
export const GET: RequestHandler = async (event) => {
  const { notices, failed } = await loadGlobalNotices(event.fetch);
  if (failed) skipPageCache(event.locals);
  return jsonForEdge(
    event,
    { status: "success", data: notices },
    { offHeaders: { "cache-control": NO_STORE_CONTROL } }
  );
};
