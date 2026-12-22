import { redirect } from "@sveltejs/kit";
import { masterApi } from "#lib/server/api.js";
import { oldStoryHref } from "#lib/server/old-sites.js";
import type { PageServerLoad } from "./$types";

// Temporary: a story Neo does not have yet leads to a list.
export const load: PageServerLoad = async ({ params, fetch }) =>
  redirect(307, await oldStoryHref(masterApi(fetch), params));
