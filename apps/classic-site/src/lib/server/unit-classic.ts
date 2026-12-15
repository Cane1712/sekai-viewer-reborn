// Every song with the unit's tag for the unit page; Reborn's unit load has only the newest six.
import { getMusicsByRegionList } from "@platform/sekai-master-api-sdk";
import type { UnitSong } from "#classic/character-classic.js";

/** At most this many pages of 100 songs (the Virtual Singer tag has several hundred). */
const MAX_SONG_PAGES = 20;

/**
 * Every song with the unit's tag, in ID order. Unreleased songs are included only with
 * `spoiler`.
 */
export const fetchAllUnitSongs = async (
  baseUrl: string,
  region: string,
  tag: string,
  spoiler: boolean
): Promise<UnitSong[]> => {
  const songs: UnitSong[] = [];
  for (let page = 1; page <= MAX_SONG_PAGES; page += 1) {
    const response = await getMusicsByRegionList({
      baseUrl,
      path: { region },
      query: { page, page_size: 100, tag, spoiler, sort_by: "id", sort_order: "asc" }
    });
    if (response.error || !response.data) throw new Error("Failed to load unit songs.");
    const root = response.data as { items?: unknown[]; pagination?: { has_next?: boolean } };
    for (const raw of root.items ?? []) {
      const node =
        raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
      const id = typeof node?.id === "number" ? node.id : Number.NaN;
      if (!Number.isSafeInteger(id)) continue;
      songs.push({
        id,
        title: typeof node?.title === "string" ? node.title : `#${id}`,
        assetbundleName: typeof node?.assetbundleName === "string" ? node.assetbundleName : null
      });
    }
    if (!root.pagination?.has_next) break;
  }
  return songs;
};
