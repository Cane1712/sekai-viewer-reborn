import { loadCardDetail } from "#lib/server/loaders/cards.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() => loadCardDetail(masterApi(fetch), routeRegion(params.region), routeId(params.id)));
