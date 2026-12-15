// Reborn's load is not called: its query state cannot sort by title or difficulty level and has
// no outside character, difficulty range or release date filter.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchMissionCharacterOptions } from "#content/lib/server/mission-characters.js";
import {
  logMusicListFilterDebug,
  MusicRegionDataNotReadyError
} from "#content/lib/server/music-list.js";
import {
  failedLoadFallback,
  failedWhenEmpty,
  holdForPageCache,
  skipPageCache
} from "#content/lib/server/page-cache.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#content/lib/server/unit-profiles.js";
import { parseMusicListQueryState } from "#classic/music-list-query.js";
import { loadMusicListEntryPage } from "#classic/server/music-list-classic.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const query = parseMusicListQueryState(url.searchParams, region);
  // `?page=` is set when the list shows numbered pages; infinite scroll starts at page 1.
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();

  // Everything streams; a failed request resolves to null (or an empty value) so the page can
  // show its error state or leave the optional part out, and the page is then not cached.
  const incomplete = () => skipPageCache(locals);
  const firstPage = loadMusicListEntryPage(baseUrl, region, query, page, incomplete);
  // The warning for the region-exclusive filter while region availability is still being built
  // (the API answers "not ready"); true only for that error.
  const regionDataNotReady = firstPage.then(
    () => false,
    (error: unknown) => error instanceof MusicRegionDataNotReadyError
  );
  const catalogue = firstPage.catch((error: unknown) => {
    logMusicListFilterDebug("initial exception", { region, query, page, error });
    return null;
  });
  const characters = fetchMissionCharacterOptions(baseUrl, region, incomplete)
    .then(failedWhenEmpty(locals))
    .catch(() => null);
  const unitProfiles = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then(toUnitProfileMap)
    .catch((): Record<string, string> => failedLoadFallback(locals, {}));

  await holdForPageCache(locals, [catalogue, characters, unitProfiles]);
  return { region, query, page, catalogue, regionDataNotReady, characters, unitProfiles };
};
