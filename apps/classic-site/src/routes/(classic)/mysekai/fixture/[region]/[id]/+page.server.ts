import { load as rebornLoad } from "#content/routes/mysekai/fixture/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/mysekai/fixture/[region]/[id]/$types.js";
import type { MysekaiDetailPayload, MysekaiFixtureDetail } from "#content/lib/domain/mysekai.js";
import { parseRouteId } from "#content/lib/route-id.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import { fetchMysekaiFixtureDetail } from "#content/lib/server/mysekai.js";
import {
  failedLoadFallback,
  holdForPageCache,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import type { MysekaiFixtureTalk } from "#classic/mysekai-fixture-query.js";
import { findMysekaiElsewhere } from "#classic/server/mysekai-elsewhere.js";
import { getMysekaiFixtureTalks } from "#classic/server/mysekai-fixture-index.js";
import { getPageCacheHoldMsLeft } from "#classic/server/request.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

// The record is awaited (one cached request) so an id no region has answers with a 404 status;
// one only JP has links there.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const id = parseRouteId(event.params.id)!;
  const baseUrl = getMasterApiBaseUrl();
  const result: MysekaiDetailPayload<MysekaiFixtureDetail> = await reborn.payload;
  const availableIn = await findMysekaiElsewhere(result.status, reborn.region, () =>
    fetchMysekaiFixtureDetail(baseUrl, "jp", id)
  );
  // A missing talk table shows no talks, and a failed or incomplete answer keeps the page out of
  // the edge cache.
  const incomplete = () => skipPageCache(event.locals);
  const talks: Promise<MysekaiFixtureTalk[]> = getMysekaiFixtureTalks(
    reborn.region,
    id,
    incomplete
  ).catch(() => failedLoadFallback(event.locals, []));
  const characters = fetchMissionCharacterOptions(baseUrl, reborn.region, incomplete).catch(
    () => null
  );
  await holdForPageCache(
    event.locals,
    [talks, characters],
    undefined,
    getPageCacheHoldMsLeft(event.locals)
  );
  return { ...reborn, payload: result, talks, characters, availableIn };
};
