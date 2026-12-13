import {
  getUnitProfilesByRegionByUnit,
  getUnitProfilesByRegionByUnitMembers
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import type { MusicListItem } from "#lib/server/music-list.js";
import { parseUnitDetail, parseUnitMembers } from "#lib/server/unit-detail.js";
import { fetchUnitSongs, getUnitSongTag } from "#lib/server/unit-songs.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import type { PageServerLoad } from "./$types";
import { failedLoadFallback, holdForPageCache, isNotFoundRender } from "#lib/server/page-cache.js";

type UnitSongs = { items: MusicListItem[]; loadFailed: boolean };

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const unit = resolveCanonicalUnitSlug(params.unit);
  const baseUrl = getMasterApiBaseUrl();

  const payload = unit
    ? Promise.all([
        getUnitProfilesByRegionByUnit({ baseUrl, path: { region, unit } }),
        getUnitProfilesByRegionByUnitMembers({ baseUrl, path: { region, unit } })
      ])
        .then(([profileResponse, membersResponse]) => {
          if (profileResponse.error) return { unit: null, members: [], loadFailed: false as const };
          const detail = parseUnitDetail(profileResponse.data);
          return {
            unit: detail,
            members: membersResponse.error
              ? failedLoadFallback(locals, [])
              : parseUnitMembers(membersResponse.data),
            loadFailed: false as const
          };
        })
        .catch(() => ({ unit: null, members: [], loadFailed: true as const }))
    : Promise.resolve({ unit: null, members: [], loadFailed: false as const });

  // Streams separately and starts at once, so the profile and roster never wait for the
  // songs and the songs never wait for the profile.
  const songTag = getUnitSongTag(unit);
  const songs: Promise<UnitSongs> = songTag
    ? fetchUnitSongs(baseUrl, region, songTag, readSpoilerQuery(url.searchParams))
        .then((items) => ({ items, loadFailed: false }))
        .catch(() => ({ items: [], loadFailed: true }))
    : Promise.resolve({ items: [], loadFailed: false });

  payload.catch(() => {});
  songs.catch(() => {});
  // An unknown unit, or a profile request that failed, renders as not found: never cached.
  await holdForPageCache(
    locals,
    [payload, songs],
    ([unitPayload, unitSongs]) => isNotFoundRender(unitPayload, "unit") || unitSongs.loadFailed
  );
  return { region, unit, payload, songTag, songs };
};
