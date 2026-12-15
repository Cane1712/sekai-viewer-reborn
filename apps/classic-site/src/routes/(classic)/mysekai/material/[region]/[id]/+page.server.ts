import { load as rebornLoad } from "#content/routes/mysekai/material/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/mysekai/material/[region]/[id]/$types.js";
import type { MysekaiDetailPayload, MysekaiMaterialDetail } from "#content/lib/domain/mysekai.js";
import { parseRouteId } from "#content/lib/route-id.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMysekaiMaterialDetail } from "#content/lib/server/mysekai.js";
import { findMysekaiElsewhere } from "#classic/server/mysekai-elsewhere.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

// The record is awaited (one cached request) so an id no region has answers
// with a 404 status; one only JP has links there.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const id = parseRouteId(event.params.id)!;
  const result: MysekaiDetailPayload<MysekaiMaterialDetail> = await reborn.payload;
  const availableIn = await findMysekaiElsewhere(result.status, reborn.region, () =>
    fetchMysekaiMaterialDetail(getMasterApiBaseUrl(), "jp", id)
  );
  return { ...reborn, payload: result, availableIn };
};
