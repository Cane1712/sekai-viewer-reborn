// The region is `?region=` only (JP without it), so the answer is the same for every visitor.
import { resolveTrackerRegion } from "#classic/legacy-routes.js";
import { loadTeamBuilderIndex } from "#classic/server/team-builder.js";
import type { RequestHandler } from "./$types";

/** Fetched when the add-card dialog first opens. */
export const GET: RequestHandler = async ({ setHeaders, url }) => {
  const region = resolveTrackerRegion(url.searchParams.get("region"));
  const index = await loadTeamBuilderIndex(region);
  setHeaders({
    "cache-control": index.status === "available" ? "public, max-age=600" : "private, no-store"
  });
  return Response.json(index);
};
