import { redirect } from "@sveltejs/kit";
import { isRegion } from "@platform/sekai-domain";
import type { PageServerLoad } from "./$types";

// The old site's character list: Neo's Characters entry.
export const load: PageServerLoad = ({ params }) =>
  redirect(308, isRegion(params.region) ? `/characters?region=${params.region}` : "/characters");
