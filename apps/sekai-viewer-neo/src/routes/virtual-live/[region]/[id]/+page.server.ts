import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// The old site's virtual live page: Neo names it `/live/…`.
export const load: PageServerLoad = ({ params, url }) =>
  redirect(308, `/live/${params.region}/${params.id}${url.search}`);
