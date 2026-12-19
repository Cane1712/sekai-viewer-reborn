import { loadGacha } from "#lib/server/loaders/gachas.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() => loadGacha(masterApi(fetch), routeRegion(params.region), routeId(params.id)));
