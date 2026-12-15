// Every card of a region with the few fields the gacha and event pages need (character, supply,
// rarity, attribute, support unit, release time, art), from the master API card list, kept in
// memory for an hour. The gacha list reads pick-up characters and supply kinds from it; the
// event detail computes the boost cards from it.
import { getCardsByRegionList } from "@platform/sekai-master-api-sdk";
import { getMasterApiV1BaseUrl } from "#content/lib/server/catalogue-data.js";
import { fetchRemainingPages, readTotalPages } from "./paged-requests";

export type IndexedCard = {
  id: number;
  characterId: number;
  attr: string | null;
  rarityType: string | null;
  supportUnit: string | null;
  supplyType: string | null;
  releaseAt: number | null;
  assetbundleName: string | null;
  prefix: string | null;
  initialSpecialTrainingStatus: string | null;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 100;
const CACHE_TTL_MS = 60 * 60 * 1000;

type Row = Record<string, unknown>;
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const obj = (value: unknown): Row | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;

export const toIndexedCard = (row: Row): IndexedCard | null => {
  const id = num(row.id);
  const characterId = num(obj(row.character)?.id) ?? num(row.characterId);
  if (id === null || characterId === null) return null;
  return {
    id,
    characterId,
    attr: str(row.attr),
    rarityType: str(obj(row.cardRarity)?.cardRarityType) ?? str(row.cardRarityType),
    supportUnit: str(row.supportUnit),
    supplyType: str(obj(row.cardSupply)?.cardSupplyType) ?? str(row.cardSupplyType),
    releaseAt: num(row.releaseAt) ?? num(row.archivePublishedAt),
    assetbundleName: str(row.assetbundleName),
    prefix: str(row.prefix),
    initialSpecialTrainingStatus: str(row.initialSpecialTrainingStatus)
  };
};

const fetchPage = async (baseUrl: string, region: string, spoiler: boolean, page: number) => {
  const response = await getCardsByRegionList({
    baseUrl: getMasterApiV1BaseUrl(baseUrl),
    path: { region },
    query: { page, page_size: PAGE_SIZE, spoiler, sort_by: "id", sort_order: "asc" }
  });
  if (response.error || !response.data) throw new Error("Failed to load cards.");
  return response.data;
};

const fetchAllCards = async (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<IndexedCard[]> => {
  const first = await fetchPage(baseUrl, region, spoiler, 1);
  const rest = await fetchRemainingPages(
    readTotalPages(first.pagination?.total_pages) ?? 1,
    MAX_PAGES,
    (page) => fetchPage(baseUrl, region, spoiler, page)
  );
  return [first, ...rest]
    .flatMap((page) => (page.items ?? []) as Row[])
    .map(toIndexedCard)
    .filter((card): card is IndexedCard => card !== null);
};

type CacheEntry = { expiresAt: number; value: Promise<Map<number, IndexedCard>> };
const cache = new Map<string, CacheEntry>();

/**
 * The region's cards by id as the master API lists them with `spoiler`, cached for an hour (a
 * failure is not cached).
 */
export const loadCardIndex = (
  baseUrl: string,
  region: string,
  spoiler: boolean
): Promise<Map<number, IndexedCard>> => {
  const now = Date.now();
  const key = `${region}:${spoiler}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;
  const value = fetchAllCards(baseUrl, region, spoiler).then(
    (cards) => new Map(cards.map((card) => [card.id, card]))
  );
  cache.set(key, { expiresAt: now + CACHE_TTL_MS, value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
};
