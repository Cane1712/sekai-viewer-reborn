import { loadModel } from "#lib/server/loaders/models.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch, url }) =>
  withApi(() => loadModel(masterApi(fetch), pageRegion(url), params.key));
