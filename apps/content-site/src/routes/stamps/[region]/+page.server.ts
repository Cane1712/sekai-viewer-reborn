import { normalizeRegion } from "#lib/i18n/region.js";
import { parseStampListQuery } from "#lib/domain/stamp.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { fetchStampListPage } from "#lib/server/stamps.js";
import type { PageServerLoad } from "./$types";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseStampListQuery(url.searchParams);
  const baseUrl = getMasterApiBaseUrl();
  // In page mode the address names the page to show.
  const requestedPage = readRequestedListPage(url, locals);
  // Both stream; a failed request resolves to null so the page can show its error state.
  const catalogue = fetchStampListPage(baseUrl, region, query, requestedPage)
    .then(skipWhenPastLastPage(locals, requestedPage))
    .catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, () =>
    skipPageCache(locals)
  ).catch(() => null);

  await holdForPageCache(locals, [catalogue, characters]);
  return { region, query, catalogue, characters };
};
