// `/region-switch?to=<path>&region=<region>`: sends the visitor to the same page in another
// region. A detail page goes to the same item when that region has it, else to that region's
// list; anything else under a region route only changes its region segment. `to` may carry the
// base path or not; the answer always does.
import { redirect } from "@sveltejs/kit";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { base } from "#classic/paths.js";
import { fetchItemRegions, regionSwitchLocation } from "#classic/server/region-switch-target.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url }) => {
  const location = await regionSwitchLocation(
    url.searchParams,
    (prefix, id) => fetchItemRegions(getMasterApiBaseUrl(), prefix, id),
    base
  );
  redirect(307, location);
};
