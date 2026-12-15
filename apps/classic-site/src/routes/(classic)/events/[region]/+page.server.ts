// Reborn's load is not called: its query state knows only the name, type and unit filters, and
// the other filters and the name sort need raw master tables (`#classic/server/event-catalogue`).
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import {
  failedWhenEmpty,
  holdForPageCache,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import { fetchUnitProfiles } from "#content/lib/server/unit-profiles.js";
import { parseEventListQuery } from "#classic/event-list-query.js";
import { fetchEventListPage } from "#classic/server/event-catalogue.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseEventListQuery(url.searchParams);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // All stream; a failed request resolves to null so the page can show its error state, and the
  // page is then not cached.
  const incomplete = () => skipPageCache(locals);
  const catalogue = fetchEventListPage(baseUrl, region, query, page, incomplete).catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, incomplete)
    .then(failedWhenEmpty(locals))
    .catch(() => null);
  const units = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then((profiles) => profiles.map((profile) => ({ unit: profile.unit, name: profile.unitName })))
    .catch(() => null);

  await holdForPageCache(locals, [catalogue, characters, units]);
  return { region, query, page, catalogue, characters, units };
};
