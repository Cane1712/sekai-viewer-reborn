// The old `/events/<region>/list/data` address, under the classic base path.
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ params, url }) => {
  const region = normalizeRegion(params.region);
  const query = url.searchParams.toString();
  redirect(
    308,
    `${resolve("/(classic)/events/[region]/data", { region })}${query ? `?${query}` : ""}`
  );
};
