// Titles > Others, and Titles > Kizuna with `?honor_type=bonds`. Reborn's load pages title
// groups, while these lists show single titles, so the catalogue stays on the server and the
// page streams the slice the URL asks for.
import {
  isBondsHonorList,
  parseBondsHonorListQuery,
  parseHonorListQuery
} from "#classic/honor-query.js";
import {
  fetchBondsHonorIndex,
  fetchHonorIndex,
  queryBondsHonors,
  queryHonors
} from "#classic/server/honor-index.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchBondsHonorViewData } from "#content/lib/server/honor-list.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import {
  holdForPageCache,
  isDegradedLoadValue,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  const query = parseHonorListQuery(url.searchParams);
  const bondsQuery = parseBondsHonorListQuery(url.searchParams);

  if (isBondsHonorList(url.searchParams)) {
    const bondsCatalogue = fetchBondsHonorIndex(baseUrl, region)
      .then((index) => queryBondsHonors(index, bondsQuery, page))
      .catch(() => null);
    const characters = fetchMissionCharacterOptions(baseUrl, region, () =>
      skipPageCache(locals)
    ).catch(() => null);
    // The dialog's Virtual Singer outfit option, incomplete without unit names.
    const bondsView = fetchBondsHonorViewData(baseUrl, region).catch(() => null);
    await holdForPageCache(
      locals,
      [bondsCatalogue, characters, bondsView],
      (values) =>
        values.some(isDegradedLoadValue) || Object.keys(values[2]?.unitNames ?? {}).length === 0
    );
    return {
      region,
      page,
      kind: "bonds" as const,
      query,
      bondsQuery,
      catalogue: null,
      bondsCatalogue,
      honorTypes: Promise.resolve([] as string[]),
      characters,
      bondsView
    };
  }

  const index = fetchHonorIndex(baseUrl, region);
  index.catch(() => {});
  const catalogue = index.then((value) => queryHonors(value, query, page)).catch(() => null);
  const honorTypes = index.then((value) => value.honorTypes).catch(() => [] as string[]);
  await holdForPageCache(locals, [catalogue]);
  return {
    region,
    page,
    kind: "others" as const,
    query,
    bondsQuery,
    catalogue,
    bondsCatalogue: null,
    honorTypes,
    characters: null,
    bondsView: null
  };
};
