// The Kizuna rank rewards of one character pair, for the Kizuna title dialog.
import { fetchBondsRankRewards } from "#classic/server/mission-raw.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parseRouteId } from "#content/lib/route-id.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params }) => {
  const groupId = parseRouteId(params.groupId);
  if (groupId === null) return Response.json({ error: true }, { status: 400 });
  const rewards = await fetchBondsRankRewards(
    getMasterApiBaseUrl(),
    normalizeRegion(params.region),
    groupId
  ).catch(() => null);
  return rewards
    ? Response.json({ items: rewards })
    : Response.json({ error: true }, { status: 502 });
};
