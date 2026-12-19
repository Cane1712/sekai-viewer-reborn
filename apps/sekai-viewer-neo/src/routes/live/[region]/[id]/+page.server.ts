import { loadVirtualLive } from "#lib/server/loaders/virtual-lives.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() => loadVirtualLive(masterApi(fetch), routeRegion(params.region), routeId(params.id)));
