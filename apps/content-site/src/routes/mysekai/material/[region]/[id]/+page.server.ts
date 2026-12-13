import { error } from "@sveltejs/kit";
import { loadMysekaiDetail } from "#lib/domain/mysekai.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { fetchMysekaiMaterialDetail } from "#lib/server/mysekai.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const region = normalizeRegion(params.region);
  const payload = loadMysekaiDetail(params.id, (id) =>
    fetchMysekaiMaterialDetail(getMasterApiBaseUrl(), region, id)
  );
  await holdForPageCache(locals, [payload]);
  return { region, id: params.id, payload };
};
