import { loadMusicDetail } from "#lib/server/loaders/musics.js";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() => loadMusicDetail(masterApi(fetch), routeRegion(params.region), routeId(params.id)));
