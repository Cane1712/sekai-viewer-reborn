// Reborn's load is not called: it imports `#content/lib/domain/unit-icon.js`, whose
// `asset("logos/logo_<unit>.png")` does not type-check against this build's static file list,
// and it answers only a six-song preview. The profile and roster are awaited so the page
// renders on the server; the songs stream.
import { error } from "@sveltejs/kit";
import {
  getUnitProfilesByRegionByUnit,
  getUnitProfilesByRegionByUnitMembers
} from "@platform/sekai-master-api-sdk";
import { normalizeUnitIconSlug } from "@platform/ui-shell";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { failedLoadFallback, holdForPageCache } from "#content/lib/server/page-cache.js";
import {
  parseUnitDetail,
  parseUnitMembers,
  type UnitDetail,
  type UnitMember
} from "#content/lib/server/unit-detail.js";
import { getUnitSongTag } from "#content/lib/server/unit-songs.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import type { UnitSong } from "#classic/character-classic.js";
import { fetchAllUnitSongs } from "#classic/server/unit-classic.js";
import type { PageServerLoad } from "./$types";

export type UnitSongs = { items: UnitSong[]; loadFailed: boolean };
export type UnitPayload = {
  unit: UnitDetail | null;
  members: UnitMember[];
  loadFailed: boolean;
};

const readSeq = (payload: unknown): number | null => {
  const seq =
    payload !== null && typeof payload === "object" ? (payload as { seq?: unknown }).seq : null;
  return typeof seq === "number" && Number.isFinite(seq) ? seq : null;
};

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const unit = normalizeUnitIconSlug(params.unit);
  const baseUrl = getMasterApiBaseUrl();

  const songTag = getUnitSongTag(unit);
  const songs: Promise<UnitSongs> = songTag
    ? fetchAllUnitSongs(baseUrl, region, songTag, readSpoilerQuery(url.searchParams))
        .then((items) => ({ items, loadFailed: false }))
        .catch(() => ({ items: [], loadFailed: true }))
    : Promise.resolve({ items: [], loadFailed: false });
  songs.catch(() => {});

  let seq: number | null = null;
  const payload: UnitPayload = unit
    ? await Promise.all([
        getUnitProfilesByRegionByUnit({ baseUrl, path: { region, unit } }),
        getUnitProfilesByRegionByUnitMembers({ baseUrl, path: { region, unit } })
      ])
        .then(([profileResponse, membersResponse]): UnitPayload => {
          // Only the API's 404 says the unit does not exist; any other error is a failed load.
          if (profileResponse.error) {
            return {
              unit: null,
              members: [],
              loadFailed: profileResponse.response?.status !== 404
            };
          }
          seq = readSeq(profileResponse.data);
          return {
            unit: parseUnitDetail(profileResponse.data),
            members: membersResponse.error
              ? failedLoadFallback(locals, [])
              : parseUnitMembers(membersResponse.data),
            loadFailed: false
          };
        })
        .catch((): UnitPayload => ({ unit: null, members: [], loadFailed: true }))
    : { unit: null, members: [], loadFailed: false };
  // An unknown unit is not a page (the five units and the Virtual Singers exist in every region).
  if (!payload.unit && !payload.loadFailed) error(404, "Not found");
  // A failed profile or song request renders an error state, which is never cached.
  await holdForPageCache(
    locals,
    [songs],
    ([unitSongs]) => payload.loadFailed || unitSongs.loadFailed
  );

  return { region, unit, songTag, payload, seq, songs };
};
