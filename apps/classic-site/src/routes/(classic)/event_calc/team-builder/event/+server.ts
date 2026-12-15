// The region is `?region=` only (JP without it), so the answer is the same for every visitor.
import { resolveTrackerRegion } from "#classic/legacy-routes.js";
import { loadTeamBuilderEvent } from "#classic/server/team-builder.js";
import type { RequestHandler } from "./$types";

/** One event's deck and card bonuses (`?eventId=`). */
export const GET: RequestHandler = async ({ setHeaders, url }) => {
  const region = resolveTrackerRegion(url.searchParams.get("region"));
  const eventId = Number(url.searchParams.get("eventId"));
  if (!Number.isSafeInteger(eventId) || eventId <= 0)
    return Response.json({ status: "invalid-request" }, { status: 400 });
  const data = await loadTeamBuilderEvent(region, eventId);
  setHeaders({
    "cache-control": data.status === "available" ? "public, max-age=600" : "private, no-store"
  });
  return Response.json(data);
};
