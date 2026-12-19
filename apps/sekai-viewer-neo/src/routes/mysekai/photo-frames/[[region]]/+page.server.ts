import { redirectLegacyList } from "#lib/server/legacy-routes.js";
import type { PageServerLoad } from "./$types";

// The old site's list page: a Library tab now.
export const load: PageServerLoad = ({ params, url }) =>
  redirectLegacyList("mysekai/photo-frames", params.region, url);
