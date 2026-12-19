import {
  type ComicSummary,
  type CostumeSummary,
  type MasterApi,
  type Region,
  type StampSummary
} from "@platform/sekai-domain";
import type { LibraryQuery } from "#lib/views/library/library-query.js";
import { allSearch } from "#lib/views/library/search-apply.js";
import { listSpoiler, optional } from "#lib/server/api.js";
import type { CardListItem } from "./cards.js";
import { fetchComicPage, fetchCostumePage, fetchStampPage } from "./collections.js";
import {
  fetchEventPage,
  fetchKindPage,
  toEventRow,
  toListPage,
  type EventRow,
  type ListPage
} from "./events-list.js";
import { fetchSearch, searchKindPage, type SearchKind } from "./search.js";
import {
  fetchSongPage,
  toGachaRow,
  toCardRow,
  toLiveRow,
  toSongRow,
  type GachaRow,
  type LiveRow,
  type SongRow
} from "./library.js";

/** How many items each section of All shows; "Show more" leads to the category. */
export const ALL_SECTION_SIZE = {
  cards: 4,
  events: 3,
  gacha: 3,
  songs: 3,
  live: 3,
  costumes: 4,
  stamps: 6,
  comics: 3
} as const;

/** A section's first items, null when the API fails; the section itself is null when it cannot
 * apply the conditions (no character or name filter for its kind). */
type Section<T> = Promise<ListPage<T> | null> | null;

export type AllSections = {
  readonly cards: Section<CardListItem>;
  readonly events: Section<EventRow>;
  readonly gacha: Section<GachaRow>;
  readonly songs: Section<SongRow>;
  readonly live: Section<LiveRow>;
  readonly costumes: Section<CostumeSummary>;
  readonly stamps: Section<StampSummary>;
  readonly comics: Section<ComicSummary>;
};

/**
 * The library's All tab: the first items of every kind, one request each, side by side and
 * streamed so the page never waits for them. Characters narrow cards, costumes and stamps by
 * character and events and songs by the characters' units; the text searches names; the
 * attribute narrows cards, and events by their deck bonus attribute. A kind the API cannot
 * narrow by an active condition is left out: gachas, virtual lives and comics with characters,
 * gachas and comics with text. The text may name characters, units, an attribute or a rarity
 * in any language (`search-apply.ts`): each section takes what it can and searches names with
 * the rest.
 */
export const loadAll = (api: MasterApi, region: Region, query: LibraryQuery) => {
  const search = allSearch(query);
  const { characters, units, attr, rarity, blank } = search;
  const q = query.q;
  const byCharacter = characters.length > 0 || search.meaning.units.length > 0;
  const name = (section: Parameters<typeof search.text>[0]): string | undefined =>
    search.text(section) || undefined;
  const size = ALL_SECTION_SIZE;
  // Song, card and event names match in every server's language (`search.ts`): a section with
  // text asks the search with its own conditions, and when the three search the same text with
  // no other condition, one request serves them.
  const plainText = (kind: SearchKind): string | undefined =>
    ({
      musics: byCharacter ? undefined : name("songs"),
      cards: byCharacter || attr || rarity ? undefined : name("cards"),
      events: byCharacter || attr ? undefined : name("events")
    })[kind];
  const text = plainText("musics");
  const together =
    text !== undefined && text === plainText("cards") && text === plainText("events")
      ? optional(() =>
          fetchSearch(api, region, {
            q: text,
            pageSize: Math.max(size.cards, size.songs, size.events),
            spoiler: listSpoiler()
          })
        )
      : null;
  const fromSearch = <T>(
    kind: SearchKind,
    count: number,
    read: (value: unknown) => T | null
  ): Section<T> =>
    together &&
    together.then((body) => {
      if (body === null) return null;
      const page = searchKindPage(body, kind, read);
      return { ...page, items: page.items.slice(0, count) };
    });

  const sections: AllSections = {
    cards:
      fromSearch("cards", size.cards, toCardRow) ??
      optional(() =>
        fetchKindPage(
          api,
          region,
          "cards",
          {
            page: 1,
            page_size: size.cards,
            character: characters.join(",") || undefined,
            unit: search.meaning.units.join(",") || undefined,
            attr: attr ?? undefined,
            rarity: rarity ?? undefined,
            name: name("cards"),
            spoiler: listSpoiler(),
            sort_by: "releaseAt",
            sort_order: "desc"
          },
          toCardRow
        )
      ),
    events:
      fromSearch("events", size.events, toEventRow) ??
      optional(() =>
        fetchEventPage(api, region, {
          pageSize: size.events,
          name: name("events"),
          unit: byCharacter ? [...units] : undefined,
          attr: attr ?? undefined
        })
      ),
    gacha:
      byCharacter || q
        ? null
        : optional(async () =>
            toListPage(
              await api.get(`gachas/${region}/list`, {
                page: 1,
                page_size: size.gacha,
                sort_by: "startAt",
                sort_order: "desc"
              }),
              toGachaRow
            )
          ),
    songs:
      fromSearch("musics", size.songs, toSongRow) ??
      optional(() =>
        fetchSongPage(api, region, {
          pageSize: size.songs,
          name: name("songs"),
          units: byCharacter ? [...units] : undefined
        })
      ),
    live: byCharacter
      ? null
      : optional(async () =>
          toListPage(
            await api.get(`virtualLives/${region}/list`, {
              page: 1,
              page_size: size.live,
              name: name("live"),
              sort_by: "startAt",
              sort_order: "desc"
            }),
            toLiveRow
          )
        ),
    costumes: optional(() =>
      fetchCostumePage(api, region, {
        pageSize: size.costumes,
        characters: search.people,
        name: name("costumes")
      })
    ),
    stamps: optional(() =>
      fetchStampPage(api, region, {
        pageSize: size.stamps,
        characters: search.people,
        name: name("stamps")
      })
    ),
    comics:
      byCharacter || q
        ? null
        : optional(() => fetchComicPage(api, region, { pageSize: size.comics }))
  };
  return { region, query, blank, characters, sections };
};

export type AllData = ReturnType<typeof loadAll>;
