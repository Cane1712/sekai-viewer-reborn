import { redirectLegacyList } from "#lib/server/legacy-routes.js";
import type { PageServerLoad } from "./$types";

// The old site's event list page: the Library's Events tab now.
export const load: PageServerLoad = ({ params, url }) =>
  redirectLegacyList("events", params.region, url);
