import { error } from "@sveltejs/kit";
import { loadMysekaiDetail } from "#lib/domain/mysekai.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { fetchCostumeOutfitDetail } from "#lib/server/costumes.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import type { PageServerLoad } from "./$types";
import { holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const spoiler = readSpoilerQuery(url.searchParams);
  const payload = loadMysekaiDetail(params.id, (id) =>
    fetchCostumeOutfitDetail(baseUrl, region, id, spoiler)
  );
  // Only names the outfit's characters, so the page still works without it.
  const characters = fetchMissionCharacterOptions(baseUrl, region, () =>
    skipPageCache(locals)
  ).catch(() => null);

  await holdForPageCache(locals, [payload, characters]);
  return { region, id: params.id, payload, characters };
};
