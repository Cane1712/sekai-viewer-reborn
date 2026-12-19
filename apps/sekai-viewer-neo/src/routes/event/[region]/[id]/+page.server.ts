import { loadEventDetail } from "#lib/server/loaders/events.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() =>
    loadEventDetail(masterApi(fetch), fetch, routeRegion(params.region), routeId(params.id))
  );
