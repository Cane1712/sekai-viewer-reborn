import { redirect } from "@sveltejs/kit";
import { isRegion } from "@platform/sekai-domain";
import { masterApi } from "#lib/server/api.js";
import { currentEventHref } from "#lib/server/old-sites.js";
import type { PageServerLoad } from "./$types";

// The tools site's music recommender: the current event's song pick.
export const load: PageServerLoad = async ({ url, fetch }) => {
  const asked = url.searchParams.get("region");
  const region = isRegion(asked) ? asked : "jp";
  redirect(307, await currentEventHref(masterApi(fetch), region, "pick"));
};
