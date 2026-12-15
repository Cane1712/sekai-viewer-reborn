import { holdForPageCache } from "#lib/server/page-cache.js";
import { loadPatronList } from "#classic/server/patrons.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  // Streamed; resolves to an "error" or "unavailable" result instead of rejecting. An "error"
  // result keeps the page out of the edge cache.
  const patrons = loadPatronList();
  await holdForPageCache(locals, [patrons]);
  return { patrons };
};
