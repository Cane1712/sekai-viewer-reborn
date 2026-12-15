// The browser names the visitor's saved region in the URL, so the answer depends on the URL
// alone and caches key on it. Only complete answers may be kept.
import { json } from "@sveltejs/kit";
import { normalizePrimaryRegion } from "#media-lab/lib/region-selection.svelte.js";
import { loadLive2dCharacterGroups } from "#classic/server/live2d-character-groups.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ fetch, url }) => {
  const { status, payload } = await loadLive2dCharacterGroups(
    fetch,
    normalizePrimaryRegion(url.searchParams.get("region"))
  );
  return json(payload, {
    status: status === "error" ? 503 : 200,
    headers: {
      "cache-control":
        status === "ready" ? "public, max-age=300, stale-while-revalidate=3600" : "no-store"
    }
  });
};
