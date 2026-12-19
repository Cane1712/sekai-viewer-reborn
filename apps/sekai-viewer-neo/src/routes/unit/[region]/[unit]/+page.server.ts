import { error } from "@sveltejs/kit";
import { isUnitCode } from "@platform/sekai-domain";
import { loadUnit } from "#lib/server/loaders/units.js";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) => {
  const unit = params.unit.trim().toLowerCase();
  if (!isUnitCode(unit)) error(404, "Not found");
  return withApi(() => loadUnit(masterApi(fetch), routeRegion(params.region), unit));
};
