import { redirect } from "@sveltejs/kit";
import { oldModelHref } from "#lib/server/old-sites.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params }) =>
  redirect(308, oldModelHref("chibi", params.modelName));
