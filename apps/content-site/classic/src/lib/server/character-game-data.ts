// The character page's "Game Data" blocks, paged from the master API with the character filter
// so only what the page shows is returned.
import { getCardsByRegionList, getCostume3DsByRegionList } from "@platform/sekai-master-api-sdk";
import {
  CHARACTER_COSTUME_PART_TYPES,
  type CharacterCostumePart,
  type CharacterCostumeParts,
  type CharacterGalleryCard
} from "#classic/character-classic.js";
import { parseCharacterCostumeParts, parseCharacterGalleryCards } from "./character-classic-detail";

const PAGE_SIZE = 100;
const MAX_PAGES = 40;

type PagedResponse = { items: unknown[]; totalPages: number };

const readPage = (data: unknown): PagedResponse => {
  const root = data !== null && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const pagination =
    root?.pagination !== null && typeof root?.pagination === "object"
      ? (root.pagination as Record<string, unknown>)
      : null;
  const totalPages = Number(pagination?.total_pages);
  return {
    items: Array.isArray(root?.items) ? root.items : [],
    totalPages: Number.isSafeInteger(totalPages) && totalPages > 0 ? totalPages : 1
  };
};

/** At most this many page requests run at once, so a long list does not arrive as one burst. */
const PAGE_CONCURRENCY = 5;
const RETRY_DELAY_MS = 250;

type PageFetcher = (
  page: number,
  init: { cache?: RequestCache }
) => Promise<{ data?: unknown; error?: unknown }>;

/**
 * One page, tried twice. The shared master API fetch remembers a failed URL for a minute
 * (master-api-fetch.ts), so the second try asks for `no-store` and goes to the network: a
 * first view that met a cold or briefly failing master API then still gets its answer.
 */
const fetchPageWithRetry = async (fetchPage: PageFetcher, page: number): Promise<unknown> => {
  const first = await fetchPage(page, {}).catch(() => null);
  if (first && !first.error && first.data) return first.data;
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  const second = await fetchPage(page, { cache: "no-store" });
  if (second.error || !second.data) throw new Error("Master API request failed.");
  return second.data;
};

/** Reads page 1, then the other pages a few at a time; throws when a page fails twice. */
const fetchAllPages = async (fetchPage: PageFetcher): Promise<unknown[]> => {
  const firstPage = readPage(await fetchPageWithRetry(fetchPage, 1));
  const pages = Array.from(
    { length: Math.min(firstPage.totalPages, MAX_PAGES) - 1 },
    (_, index) => index + 2
  );
  const rest: unknown[][] = new Array(pages.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < pages.length) {
      const index = next++;
      rest[index] = readPage(await fetchPageWithRetry(fetchPage, pages[index]!)).items;
    }
  };
  await Promise.all(Array.from({ length: Math.min(PAGE_CONCURRENCY, pages.length) }, worker));
  return [...firstPage.items, ...rest.flat()];
};

/** Every card of the character, in ID order. */
export const fetchCharacterGalleryCards = async (
  baseUrl: string,
  region: string,
  characterId: number,
  spoiler: boolean
): Promise<CharacterGalleryCard[]> =>
  parseCharacterGalleryCards({
    items: await fetchAllPages((page, init) =>
      getCardsByRegionList({
        ...init,
        baseUrl,
        path: { region },
        query: {
          page,
          page_size: PAGE_SIZE,
          character: String(characterId),
          spoiler,
          sort_by: "id",
          sort_order: "asc"
        }
      })
    )
  });

/**
 * The character's support units: each of the given units that one of the
 * character's cards supports (released cards only without `spoiler`). One single-card request
 * per unit.
 */
export const fetchCharacterSupportUnits = async (
  baseUrl: string,
  region: string,
  characterId: number,
  units: readonly string[],
  spoiler = false
): Promise<string[]> => {
  const found = await Promise.all(
    units.map(async (unit) => {
      const response = await getCardsByRegionList({
        baseUrl,
        path: { region },
        query: {
          page: 1,
          page_size: 1,
          character: String(characterId),
          supportUnit: unit,
          spoiler
        }
      });
      return !response.error && readPage(response.data).items.length > 0 ? unit : null;
    })
  );
  return found.filter((unit): unit is string => unit !== null);
};

/** Whether a costume row is published by `now` (a row without a publish time counts as out). */
const isPublished = (row: unknown, now: number): boolean => {
  const publishedAt =
    row !== null && typeof row === "object" ? (row as { publishedAt?: unknown }).publishedAt : null;
  return typeof publishedAt !== "number" || publishedAt <= now;
};

/**
 * The costume rows for `query`. This list takes no spoiler parameter, so without `spoiler` the
 * rows are filtered as the master API's outfit lists are: a costume whose publish time is in the
 * future is left out.
 */
const fetchCostumeRows = async (
  baseUrl: string,
  region: string,
  query: { character_id: string; color_id?: string; group_id?: string },
  spoiler: boolean
): Promise<unknown[]> => {
  const rows = await fetchAllPages((page, init) =>
    getCostume3DsByRegionList({
      ...init,
      baseUrl,
      path: { region },
      query: { page, page_size: PAGE_SIZE, sort_by: "id", sort_order: "asc", ...query }
    })
  );
  const now = Date.now();
  return spoiler ? rows : rows.filter((row) => isPublished(row, now));
};

/** The character's first-color costume parts, by part type. */
export const fetchCharacterCostumeParts = async (
  baseUrl: string,
  region: string,
  characterId: number,
  spoiler: boolean
): Promise<CharacterCostumeParts> => {
  const parts = parseCharacterCostumeParts(
    await fetchCostumeRows(
      baseUrl,
      region,
      { character_id: String(characterId), color_id: "1" },
      spoiler
    )
  ).filter((part) => part.colorId === 1);
  return Object.fromEntries(
    CHARACTER_COSTUME_PART_TYPES.map((type) => [
      type,
      parts.filter((part) => part.partType === type)
    ])
  ) as CharacterCostumeParts;
};

/** Every color of one costume group's part (the costume dialog). */
export const fetchCharacterCostumeGroup = async (
  baseUrl: string,
  region: string,
  characterId: number,
  groupId: number,
  partType: string,
  spoiler: boolean
): Promise<CharacterCostumePart[]> =>
  parseCharacterCostumeParts(
    await fetchCostumeRows(
      baseUrl,
      region,
      { character_id: String(characterId), group_id: String(groupId) },
      spoiler
    )
  ).filter((part) => part.groupId === groupId && part.partType === partType);
