import { CDN_CACHE_CONTROL_HEADER, isEdgeCacheEnabled } from "#lib/server/page-cache.js";
import { sekaiApiBase } from "#lib/server/sekai-api.js";
import { AVATAR_ID } from "#lib/supporters.js";
import type { RequestHandler } from "./$types";

const TIMEOUT_MS = 5_000;
/** A day in all: a browser counts the time at the edge too (`Age`). Hidden people leave with it. */
const A_DAY = "max-age=86400";
const TYPES: readonly (string | null)[] = ["image/jpeg", "image/png", "image/webp"];

const none = (status: number): Response =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

/** A supporter's picture, which sekai-api keeps; its id names its bytes. */
export const GET: RequestHandler = async ({ fetch, params: { id } }) => {
  const base = sekaiApiBase();
  if (!base || !AVATAR_ID.test(id)) return none(404);
  try {
    const picture = await fetch(`${base}/supporters/avatars/${id}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (picture.status === 404) return none(404);
    const type = picture.headers.get("content-type");
    if (!picture.ok || type === null || !TYPES.includes(type)) {
      return none(502);
    }
    return new Response(await picture.arrayBuffer(), {
      headers: {
        "content-type": type,
        "x-content-type-options": "nosniff",
        "cache-control": `public, ${A_DAY}`,
        ...(isEdgeCacheEnabled() ? { [CDN_CACHE_CONTROL_HEADER]: A_DAY } : {})
      }
    });
  } catch {
    return none(502);
  }
};
