import { musicTagByUnitCode } from "#lib/domain/unit-profile.js";
import { fetchMusicListPage, parseMusicListQueryState } from "#lib/server/music-list.js";
import type { MusicListItem } from "#lib/server/music-list.js";

/** The unit page previews its newest released songs; "View all" opens the filtered list. */
export const UNIT_SONG_PREVIEW_COUNT = 6;

/** The song list's `music_tag` filter for a canonical unit slug; null when it has none. */
export const getUnitSongTag = (unit: string | null): string | null =>
  unit ? (musicTagByUnitCode[unit] ?? null) : null;

/**
 * One request: the unit's newest songs, the song list's defaults with its tag. Unreleased
 * songs are included only with spoiler.
 */
export const fetchUnitSongs = async (
  baseUrl: string,
  region: string,
  tag: string,
  spoiler: boolean
): Promise<MusicListItem[]> => {
  const page = await fetchMusicListPage(
    baseUrl,
    region,
    { ...parseMusicListQueryState(new URLSearchParams()), tags: [tag], spoiler },
    1,
    UNIT_SONG_PREVIEW_COUNT
  );
  return page.items.slice(0, UNIT_SONG_PREVIEW_COUNT);
};
