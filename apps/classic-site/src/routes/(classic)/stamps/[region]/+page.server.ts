// Reborn's load is not called: a missing `sort_order` reads as descending here (newest first)
// where Reborn's reads ascending, and Reborn's load does not read `?page=`.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import { holdForPageCache, skipPageCache } from "#content/lib/server/page-cache.js";
import { fetchStampListPage } from "#content/lib/server/stamps.js";
import { parseClassicStampListQuery } from "#classic/stamp-classic.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseClassicStampListQuery(url.searchParams);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // Both stream; a failed request resolves to null so the page can show its error state, and the
  // page is then not cached.
  const catalogue = fetchStampListPage(baseUrl, region, query, page).catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, () =>
    skipPageCache(locals)
  ).catch(() => null);

  await holdForPageCache(locals, [catalogue, characters]);
  return { region, query, page, catalogue, characters };
};
