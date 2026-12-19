// What the player needs of songs (src/lib/audio): one song's versions, and the songs a Library
// filter lists (Play all).
import {
  musicAssetServer,
  musicTagByUnit,
  toMusic,
  type AssetServer,
  type MasterApi,
  type Music,
  type MusicVocal,
  type Region,
  type UnitCode
} from "@platform/sekai-domain";
import { loadMusicDetail } from "./musics.js";
import { fetchKindPage } from "./events-list.js";

/** A song as the player queues it. */
export type SongTrackData = {
  readonly region: Region;
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  /** The bucket of the song's jacket and audio. */
  readonly assetServer: AssetServer;
  /** Seconds of silence before the music in the full audio. */
  readonly fillerSec: number | null;
  readonly vocals: readonly MusicVocal[];
};

export const loadSongTrack = async (
  api: MasterApi,
  region: Region,
  id: number
): Promise<SongTrackData> => {
  const detail = await loadMusicDetail(api, region, id);
  return {
    region,
    id,
    title: detail.music.title,
    assetBundleName: detail.music.assetBundleName,
    assetServer: detail.assetServer,
    fillerSec: detail.music.fillerSec,
    vocals: detail.vocals
  };
};

/** A song of a list, before its versions are read. */
export type SongListEntry = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  readonly assetServer: AssetServer;
};

export type SongListQuery = {
  readonly unit?: UnitCode | null;
  readonly name?: string;
  /** The API's `sort_by` (`publishedAt`, `pronunciation`, `masterLevel`); newest first by default. */
  readonly sortBy?: string;
  readonly sortOrder?: "asc" | "desc";
};

/** Pages read at most (100 songs each): more than every server has. */
const MAX_PAGES = 20;

/** Every released song a Library filter lists, in its order. */
export const loadSongList = async (
  api: MasterApi,
  region: Region,
  query: SongListQuery
): Promise<SongListEntry[]> => {
  const songs: SongListEntry[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    // With a name, the search answers: names in every server's language (`fetchKindPage`).
    const list = await fetchKindPage(
      api,
      region,
      "musics",
      {
        page,
        page_size: 100,
        name: query.name || undefined,
        tag: query.unit ? musicTagByUnit[query.unit] : undefined,
        sort_by: query.sortBy ?? "publishedAt",
        sort_order: query.sortOrder ?? "desc"
      },
      toMusic
    );
    for (const music of list.items) songs.push(toEntry(music, region));
    if (!list.hasNext || list.total <= songs.length) break;
  }
  return songs;
};

const toEntry = (music: Music, region: Region): SongListEntry => ({
  id: music.id,
  title: music.title,
  assetBundleName: music.assetBundleName,
  assetServer: musicAssetServer(region, music.availableRegions)
});
