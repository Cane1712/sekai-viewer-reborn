import {
  buildGachaPool,
  crystalsPerPull,
  exchangeCostFromSummary,
  guaranteeLevel,
  isPermanentEnd,
  shareBelow,
  toGacha,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import { fetchCardMeta, fetchGachaPage } from "./gachas.js";

/** A wanted card in a running gacha's pool: its chances per pull. */
export type WantedPoolCard = {
  readonly id: number;
  readonly weight: number;
  readonly rarity: string;
  readonly pickup: boolean;
  readonly chance: number;
  readonly guaranteedChance: number;
};

/** A running gacha that holds wanted cards, with what the odds need. */
export type WantedGacha = {
  readonly id: number;
  readonly name: string;
  readonly assetBundleName: string | null;
  readonly endAt: number | null;
  /** Crystals a pull costs at the cheapest repeatable ten-pull, or null (no crystal pulls). */
  readonly crystalsPerPull: number | null;
  /** Points to exchange for a pick-up card, or null when the gacha has no exchange. */
  readonly exchangeCost: number | null;
  readonly guarantee: { readonly level: number; readonly below: number } | null;
  readonly cards: readonly WantedPoolCard[];
};

/** Gachas open longer than this run for good (permanent pools); left out. */
const LONG_GACHA_MS = 60 * 24 * 60 * 60 * 1000;
const RUNNING_PAGE = 30;

/**
 * The gachas running now that hold any of `wanted`, likeliest first, with those cards' chances.
 * Permanent gachas are left out: every pool card is in them, so they say nothing new.
 */
export const loadWantedGachas = async (
  api: MasterApi,
  region: Region,
  wanted: readonly number[],
  now = Date.now()
): Promise<WantedGacha[]> => {
  if (wanted.length === 0) return [];
  const page = await fetchGachaPage(
    api,
    region,
    { status: "ongoing", pageSize: RUNNING_PAGE },
    now
  );
  const running = page.items.filter(
    (item) =>
      item.startAt !== null &&
      item.endAt !== null &&
      !isPermanentEnd(item.endAt) &&
      item.endAt - item.startAt <= LONG_GACHA_MS
  );
  const want = new Set(wanted);
  const found = await Promise.all(
    running.map(async (item): Promise<WantedGacha | null> => {
      const gacha = toGacha(await optional(() => api.get(`gachas/${region}/${item.id}`)));
      if (gacha === null || !gacha.pool.some((entry) => want.has(entry.cardId))) return null;
      const meta = await fetchCardMeta(
        api,
        region,
        gacha.pool.map((entry) => entry.cardId)
      );
      const level = guaranteeLevel(gacha.behaviors);
      const pool = buildGachaPool(gacha.pool, meta, gacha.rates, gacha.pickupIds, level);
      const cards = pool.cards
        .filter((card) => want.has(card.id))
        .map(({ id, weight, rarity, pickup, chance, guaranteedChance }) => ({
          id,
          weight,
          rarity,
          pickup,
          chance,
          guaranteedChance
        }));
      if (cards.length === 0) return null;
      return {
        id: gacha.id,
        name: gacha.name,
        assetBundleName: gacha.assetBundleName,
        endAt: gacha.endAt,
        crystalsPerPull: crystalsPerPull(gacha.behaviors),
        exchangeCost: gacha.ceilItemId === null ? null : exchangeCostFromSummary(gacha.summary),
        guarantee: level > 0 ? { level, below: shareBelow(pool.shares, level) } : null,
        cards
      };
    })
  );
  const chanceOf = (gacha: WantedGacha): number =>
    gacha.cards.reduce((sum, card) => sum + card.chance, 0);
  // The likeliest first: a pick-up before a rerun that holds the same cards at a tiny rate.
  return found
    .filter((gacha): gacha is WantedGacha => gacha !== null)
    .sort((left, right) => chanceOf(right) - chanceOf(left));
};
