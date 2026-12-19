import { loadMysekaiMaterial } from "#lib/server/loaders/mysekai.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() =>
    loadMysekaiMaterial(masterApi(fetch), routeRegion(params.region), routeId(params.id))
  );
