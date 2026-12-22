import { redirect } from "@sveltejs/kit";
import { oldStoryListHref } from "#lib/server/old-sites.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params }) =>
  redirect(308, oldStoryListHref(params.storyType));
