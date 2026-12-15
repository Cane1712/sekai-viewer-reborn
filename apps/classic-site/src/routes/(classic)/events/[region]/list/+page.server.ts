// The old `/events/<region>/list` address, under the classic base path.
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, url }) => {
  const region = normalizeRegion(params.region);
  const query = url.searchParams.toString();
  redirect(308, `${resolve("/(classic)/events/[region]", { region })}${query ? `?${query}` : ""}`);
};
