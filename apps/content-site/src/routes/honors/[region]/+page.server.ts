import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  BONDS_HONOR_TYPE,
  createEmptyHonorListPage,
  fetchBondsHonorViewData,
  fetchHonorListPage,
  parseHonorListQueryState
} from "#lib/server/honor-list.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache, isDegradedLoadValue } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseHonorListQueryState(url.searchParams);
  const catalogue = fetchHonorListPage(getMasterApiBaseUrl(), region, 1, query)
    .then((page) => ({ ...page, loadFailed: false as const }))
    .catch(() => ({ ...createEmptyHonorListPage(1), loadFailed: true as const }));

  catalogue.catch(() => {});
  // Only the Bonds category needs the Virtual Singer outfit option's unit data.
  const bondsView =
    query.honorType === BONDS_HONOR_TYPE
      ? fetchBondsHonorViewData(getMasterApiBaseUrl(), region).catch(() => null)
      : Promise.resolve(null);

  // The honor-type filter always lists the Bonds type; a failed type request leaves only it.
  // Without unit names the Bonds outfit option is incomplete.
  await holdForPageCache(
    locals,
    [catalogue, bondsView],
    ([page, bonds]) =>
      isDegradedLoadValue(page) ||
      page.availableHonorTypes.length < 2 ||
      (query.honorType === BONDS_HONOR_TYPE &&
        (bonds === null || Object.keys(bonds.unitNames).length === 0))
  );
  return { region, query, catalogue, bondsView };
};
