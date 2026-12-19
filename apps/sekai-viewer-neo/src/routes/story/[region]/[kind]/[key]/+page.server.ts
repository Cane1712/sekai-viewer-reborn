import { loadStory } from "#lib/server/loaders/stories.js";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) =>
  withApi(() => loadStory(masterApi(fetch), routeRegion(params.region), params.kind, params.key));
