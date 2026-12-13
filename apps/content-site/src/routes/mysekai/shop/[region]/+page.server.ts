import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMysekaiShopItems } from "#lib/server/mysekai.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, locals }) => {
  const region = normalizeRegion(params.region);
  // The shop sells a few dozen items, so the page filters them in the browser.
  const items = fetchMysekaiShopItems(getMasterApiBaseUrl(), region).catch(() => null);
  await holdForPageCache(locals, [items]);
  return { region, items };
};
