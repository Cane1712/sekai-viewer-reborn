import {
  characterOfUnit,
  gachaStatus,
  num,
  obj,
  objs,
  regionTimeZones,
  str,
  toCheerItems,
  toSetlist,
  toVirtualLive,
  toVirtualLiveListItem,
  toVirtualLiveShows,
  type GachaStatus,
  type MasterApi,
  type Region,
  type VirtualLiveListItem
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { optional } from "#lib/server/api.js";

export type VirtualLiveListEntry = VirtualLiveListItem & { readonly status: GachaStatus };

export type VirtualLiveListQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  /** Only lives running now, not open yet, or closed. */
  readonly status?: GachaStatus;
  /** API virtual live types, such as `normal` or `cheerful_carnival`. */
  readonly types?: readonly string[];
};

export type VirtualLivePage = {
  readonly items: VirtualLiveListEntry[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

const toEntries = (items: unknown, now: number): VirtualLiveListEntry[] =>
  objs(items)
    .map(toVirtualLiveListItem)
    .filter((item): item is VirtualLiveListItem => item !== null)
    .map((item) => ({ ...item, status: gachaStatus(item.startAt, item.endAt, now) }));

/**
 * One page of a region's virtual lives, newest first. The API has no time filter: `ongoing` and
 * `upcoming` read the newest 100 lives (spoilers included) and list the matching ones on one
 * page (upcoming soonest first); `ended` filters each API page, so a page can hold fewer than
 * `pageSize` items (`hasNext` still says whether more pages exist).
 */
export const fetchVirtualLivePage = async (
  api: MasterApi,
  region: Region,
  query: VirtualLiveListQuery = {},
  now: number = Date.now()
): Promise<VirtualLivePage> => {
  const types = query.types && query.types.length > 0 ? query.types.join(",") : undefined;
  if (query.status === "ongoing" || query.status === "upcoming") {
    const body = await api.get(`virtualLives/${region}/list`, {
      page: 1,
      page_size: 100,
      spoiler: query.status === "upcoming" || undefined,
      virtual_live_type: types,
      sort_by: "startAt",
      sort_order: "desc"
    });
    const items = toEntries(body.items, now).filter((item) => item.status === query.status);
    if (query.status === "upcoming") items.sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
    return { items, total: items.length, hasNext: false, page: 1 };
  }
  const page = query.page ?? 1;
  const body = await api.get(`virtualLives/${region}/list`, {
    page,
    page_size: query.pageSize ?? 30,
    virtual_live_type: types,
    sort_by: "startAt",
    sort_order: "desc"
  });
  const pagination = obj(body.pagination);
  const items = toEntries(body.items, now).filter(
    (item) => query.status === undefined || item.status === query.status
  );
  return {
    items,
    total: num(pagination?.total) ?? items.length,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? page
  };
};

export type SetlistSong = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  /** The singers of the version sung here. */
  readonly characterIds: readonly number[];
};

/** A song's title, jacket and the singers of one of its versions. */
const fetchSong = async (
  api: MasterApi,
  region: Region,
  musicId: number,
  vocalId: number | null
): Promise<SetlistSong | null> => {
  const detail = await optional(() => api.get(`musics/${region}/${musicId}/detail`));
  const music = obj(detail?.music);
  if (!detail || !music) return null;
  const vocal = objs(detail.vocals).find((item) => num(item.id) === vocalId);
  return {
    id: musicId,
    title: str(music.title) ?? "",
    assetBundleName: str(music.assetbundleName),
    characterIds: objs(vocal?.characters)
      .filter((character) => str(character.characterType) === "game_character")
      .map((character) => num(character.characterId))
      .filter((id): id is number => id !== null)
  };
};

/** A virtual live with its shows, setlist, cheer items and rewards. */
export const loadVirtualLive = async (api: MasterApi, region: Region, id: number) => {
  const [detail, schedules, setlists, items] = await Promise.all([
    api.get(`virtualLives/${region}/${id}`),
    optional(() => api.get(`virtualLives/${region}/${id}/schedules`)),
    optional(() => api.get(`virtualLives/${region}/${id}/setlists`)),
    optional(() => api.get(`virtualLives/${region}/${id}/items`))
  ]);
  const live = toVirtualLive(detail);
  if (live === null) error(404, "Not found");

  const setlist = toSetlist(setlists?.items);
  const songRequests = new Map<number, number | null>();
  for (const entry of setlist) {
    if (entry.musicId !== null && !songRequests.has(entry.musicId)) {
      songRequests.set(entry.musicId, entry.musicVocalId);
    }
  }
  if (live.screenMusicId !== null && !songRequests.has(live.screenMusicId)) {
    songRequests.set(live.screenMusicId, null);
  }
  const songs = new Map(
    (
      await Promise.all(
        [...songRequests].map(([musicId, vocalId]) => fetchSong(api, region, musicId, vocalId))
      )
    )
      .filter((song): song is SetlistSong => song !== null)
      .map((song) => [song.id, song])
  );

  return {
    region,
    timeZone: regionTimeZones[region],
    live: {
      id: live.id,
      name: live.name,
      type: live.type,
      assetBundleName: live.assetBundleName,
      startAt: live.startAt,
      endAt: live.endAt,
      characterIds: [
        ...new Set(
          live.characterUnitIds
            .map(characterOfUnit)
            .filter((characterId): characterId is number => characterId !== null)
        )
      ]
    },
    shows: toVirtualLiveShows(schedules?.items),
    weeklyShows: live.weeklyShows,
    setlist: setlist.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      song: entry.musicId === null ? null : (songs.get(entry.musicId) ?? null),
      /** The MC part's number in the reader (`/story/<region>/live/<id>-<part>`); null without a script. */
      mcPart:
        entry.mc === null ? null : setlist.filter((item) => item.mc !== null).indexOf(entry) + 1
    })),
    cheerItems: toCheerItems(items?.items),
    rewards: live.rewards,
    screenSong: live.screenMusicId === null ? null : (songs.get(live.screenMusicId) ?? null)
  };
};

export type VirtualLiveData = Awaited<ReturnType<typeof loadVirtualLive>>;
