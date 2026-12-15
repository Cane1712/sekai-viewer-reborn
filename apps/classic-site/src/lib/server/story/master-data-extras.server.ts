// What the story selector reads beyond Reborn's master client, built from its exported
// functions and the raw master tables.
import type { StoryRouteRegion } from "#media-lab/lib/live2d/story-route.js";
import {
  fetchCardListPage,
  fetchStoryCollection,
  type StoryCardListQuery
} from "#media-lab/lib/story/master-data-client.server.js";
import type { StoryCardSummary } from "#media-lab/lib/story/story-identity.js";
import { fetchRawMasterTable, isRawMasterRegion } from "#classic/server/master-db-raw.js";

type ClientOptions = { fetch?: typeof fetch };

/**
 * One card (story-picker fields) by id; `null` when the region has no such card or has not
 * synced cards. Read from Reborn's cached card collection, so it costs no request of its own
 * once the collection is warm.
 */
export const fetchStoryCardSummary = async (
  region: StoryRouteRegion,
  cardId: number,
  options: ClientOptions = {}
): Promise<StoryCardSummary | null> => {
  const cards = await fetchStoryCollection<StoryCardSummary[]>(region, "cards", options);
  return cards.find((card) => card.id === cardId) ?? null;
};

/**
 * Every card of one character, page by page through the list endpoint's character filter.
 * Not cached.
 */
export const fetchStoryCardsByCharacter = async (
  region: StoryRouteRegion,
  characterId: number,
  options: ClientOptions = {},
  /** Applied by the API. */
  filter: Pick<StoryCardListQuery, "rarities" | "attrs" | "skills"> &
    Partial<Pick<StoryCardListQuery, "sortBy" | "sortOrder" | "spoiler">> = {}
): Promise<StoryCardSummary[]> => {
  const cards: StoryCardSummary[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await fetchCardListPage(
      region,
      {
        page,
        pageSize: 100,
        sortBy: filter.sortBy ?? "id",
        sortOrder: filter.sortOrder ?? "asc",
        characters: [String(characterId)],
        rarities: filter.rarities,
        attrs: filter.attrs,
        skills: filter.skills,
        spoiler: filter.spoiler ?? false
      },
      options
    );
    cards.push(...result.items);
    if (!result.pagination.hasNext) break;
  }
  return cards;
};

/**
 * The synopsis of one event's story, which Reborn's event story parser leaves out. Read from
 * the raw `eventStories` table; undefined when the region or the row has none.
 */
export const fetchEventStoryOutline = async (
  region: StoryRouteRegion,
  eventId: number,
  options: ClientOptions = {}
): Promise<string | undefined> => {
  if (!isRawMasterRegion(region)) return undefined;
  const rows = await fetchRawMasterTable<{ eventId?: unknown; outline?: unknown }>(
    region,
    "eventStories",
    options
  );
  const row = rows?.find((entry) => entry.eventId === eventId);
  return typeof row?.outline === "string" && row.outline.trim() ? row.outline : undefined;
};
