import { redirect } from "@sveltejs/kit";
import { isRegion } from "@platform/sekai-domain";
import { masterApi } from "#lib/server/api.js";
import { currentEventHref, oldTrackerHref } from "#lib/server/old-sites.js";
import type { PageServerLoad } from "./$types";

// The tools site's tracker: the ranking of the event it names, else of the current one.
export const load: PageServerLoad = async ({ params, url, fetch }) => {
  const region = isRegion(params.region) ? params.region : "jp";
  const named = oldTrackerHref(region, url.searchParams.get("eventId"));
  if (named) redirect(308, named);
  redirect(307, await currentEventHref(masterApi(fetch), region, "rank"));
};
