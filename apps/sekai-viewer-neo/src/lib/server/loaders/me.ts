import { fetchAllSongs } from "./library.js";
import {
  canTrain,
  cardMaxStats,
  num,
  objs,
  parseBirthday,
  str,
  toCard,
  toCardEpisodes,
  toCardPowers,
  toTrainingBonus,
  type CardMaxStats,
  type MasterApi,
  type MonthDay,
  type Region
} from "@platform/sekai-domain";
import { fetchCardPage, toCardListItem, type CardListItem } from "./cards.js";
import { skipEdgeCache } from "../page-cache.js";

// Me (spec II.5) and the bulk-add layer (III.9). The visitor's own data lives in the browser,
// so the page asks for the cards, songs and compare details it needs through /api/me/*.

/** The master API's largest page. */
const PAGE_SIZE = 100;

/** Every card of a region, in ID order: one page, then the rest at once. */
export const fetchAllCards = async (api: MasterApi, region: Region): Promise<CardListItem[]> => {
  const query = { pageSize: PAGE_SIZE, sortBy: "id", sortOrder: "asc", spoiler: true } as const;
  const first = await fetchCardPage(api, region, query);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
      fetchCardPage(api, region, { ...query, page: index + 2 })
    )
  );
  const byId = new Map<number, CardListItem>();
  for (const page of [first, ...rest]) for (const card of page.items) byId.set(card.id, card);
  return [...byId.values()];
};

/** A card as Me › Compare shows it. */
export type CompareCard = CardListItem & { readonly max: CardMaxStats | null };

/** The cards to compare, with their power at the highest level; missing cards are left out. */
export const loadCompareCards = async (
  api: MasterApi,
  region: Region,
  ids: readonly number[]
): Promise<CompareCard[]> => {
  const cards = await Promise.all(
    ids.map(async (id) => {
      try {
        const detail = await api.get(`cards/${region}/${id}/detail`);
        const card = toCard(detail.card);
        if (card === null) return null;
        const max = cardMaxStats(
          toCardPowers(detail.params),
          toCardEpisodes(detail.episodes),
          canTrain(card.rarity) ? toTrainingBonus(detail.params) : null
        );
        return { ...toCardListItem(card), max };
      } catch {
        skipEdgeCache();
        return null;
      }
    })
  );
  return cards.filter((card) => card !== null);
};

export type SongTitle = { readonly id: number; readonly title: string };

/** Up to this many songs are read one by one; more read the whole list (about 8 requests). */
const SONGS_ONE_BY_ONE = 8;

/** The titles of the visitor's favorite songs; missing songs are left out. */
export const loadSongTitles = async (
  api: MasterApi,
  region: Region,
  ids: readonly number[]
): Promise<SongTitle[]> => {
  if (ids.length > SONGS_ONE_BY_ONE) {
    const wanted = new Set(ids);
    return (await fetchAllSongs(api, region))
      .filter((song) => wanted.has(song.id))
      .map((song) => ({ id: song.id, title: song.title }));
  }
  const songs = await Promise.all(
    ids.map(async (id) => {
      try {
        const music = await api.get(`musics/${region}/${id}`);
        const title = str(music.title);
        return title === null ? null : { id, title };
      } catch {
        skipEdgeCache();
        return null;
      }
    })
  );
  return songs.filter((song) => song !== null);
};

/** Each character's birthday, by character ID. */
export const loadBirthdays = async (
  api: MasterApi,
  region: Region
): Promise<Record<number, MonthDay>> => {
  const body = await api.get(`characterProfiles/${region}/list`, { page_size: 50 });
  const birthdays: Record<number, MonthDay> = {};
  for (const profile of objs(body.items)) {
    const id = num(profile.characterId);
    const birthday = parseBirthday(str(profile.birthday));
    if (id !== null && birthday !== null) birthdays[id] = birthday;
  }
  return birthdays;
};

/** Comma-separated positive IDs from a query, at most `limit`, without repeats. */
export const parseIds = (value: string | null, limit: number): number[] =>
  [
    ...new Set(
      (value ?? "")
        .split(",")
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0)
    )
  ].slice(0, limit);
