// Reborn's load streams the first page. In numbered-pages mode the list opens at the URL's
// `?page=`, so for a later page the same data is read here with that page, and the page held
// for the cache is the one shown.
import { load as rebornLoad } from "#reborn-routes/costumes/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#reborn-types/costumes/[region]/$types.js";
import { parseCostumeListQuery } from "#lib/domain/costume.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchCostumeListPage } from "#lib/server/costumes.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const page = parsePositivePage(event.url.searchParams.get("page"));
  if (page === 1) return { ...(await callRebornLoad<RebornData>(rebornLoad, event)), page };

  const { locals } = event;
  const region = normalizeRegion(event.params.region);
  const query = parseCostumeListQuery(event.url.searchParams);
  const baseUrl = getMasterApiBaseUrl();
  const catalogue = fetchCostumeListPage(baseUrl, region, query, page).catch(() => null);
  const characters = fetchMissionCharacterOptions(baseUrl, region, () =>
    skipPageCache(locals)
  ).catch(() => null);

  await holdForPageCache(locals, [catalogue, characters]);
  return { region, query, catalogue, characters, page };
};
