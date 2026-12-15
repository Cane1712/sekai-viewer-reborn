// The region is `?region=` only (JP without it), so the answer is the same for every visitor.
import { resolveTrackerRegion } from "#classic/legacy-routes.js";
import { loadTeamBuilderCards, parseCardIds } from "#classic/server/team-builder.js";
import type { RequestHandler } from "./$types";

/** Card data for `?ids=1,2,3`. */
export const GET: RequestHandler = async ({ setHeaders, url }) => {
  const region = resolveTrackerRegion(url.searchParams.get("region"));
  const ids = parseCardIds(url.searchParams.get("ids"));
  if (ids === null) return Response.json({ status: "invalid-request", cards: [] }, { status: 400 });
  if (ids.length === 0) return Response.json({ status: "available", cards: [] });
  const result = await loadTeamBuilderCards(region, ids);
  setHeaders({
    "cache-control": result.status === "available" ? "public, max-age=600" : "private, no-store"
  });
  return Response.json(result);
};
