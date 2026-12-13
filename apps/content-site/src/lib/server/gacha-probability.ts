import {
  getCardsByRegionBatch,
  getGachasByRegionById,
  getGachasByRegionByIdRateChoiceWishes
} from "@platform/sekai-master-api-sdk";
import type {
  GachaRateChoiceWishGroup,
  GachaProbabilityCardMetadata
} from "#lib/domain/gacha-probability.js";
import type { GachaDetail } from "#lib/domain/gacha-detail.js";
import { buildGachaProbabilityCards } from "#lib/domain/gacha-probability.js";
import { parseGachaDetail } from "#lib/server/gacha-detail.js";
import { getStringLike, pickFirstString } from "#lib/server/response-values.js";

const GACHA_CARD_METADATA_BATCH_SIZE = 100;
const GACHA_PROBABILITY_CACHE_TTL_MS = 5 * 60 * 1000;
const GACHA_PROBABILITY_CACHE_MAX_ENTRIES = 32;

type ProbabilityCardMetadataResult = {
  metadata: Map<string, GachaProbabilityCardMetadata>;
  incompleteSegments: Set<string>;
  /** A card metadata batch answered an error or threw. */
  failed: boolean;
};

type GachaProbabilityPayload = {
  cards: ReturnType<typeof buildGachaProbabilityCards>;
};

/** A payload, and whether every card's metadata loaded (no failed batch, no incomplete segment). */
type GachaProbabilityResult = {
  payload: GachaProbabilityPayload;
  complete: boolean;
};

type CachedProbabilityPayload = {
  expiresAt: number;
  payload: GachaProbabilityPayload;
};

const probabilityCache = new Map<string, CachedProbabilityPayload>();
const probabilityInFlight = new Map<string, Promise<GachaProbabilityResult | null>>();

const normalize = (value: string | null): string | null => value?.trim().toLowerCase() || null;

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

const getNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const pickFirstNumber = (
  source: Record<string, unknown>,
  keys: readonly string[]
): number | null => {
  for (const key of keys) {
    const value = getNumber(source[key]);
    if (value !== null) {
      return value;
    }
  }

  return null;
};

const getRateChoiceWishGroups = (
  payload: unknown,
  wishCardIds: readonly string[],
  gacha: GachaDetail
): GachaRateChoiceWishGroup[] => {
  const root = getObject(payload);
  const response = getObject(root?.data) ?? root;
  const responseGachaId = getStringLike(response?.gachaId);
  const responseGroupId = getStringLike(response?.rateChoiceGachaWishGroupId);
  const expectedGachaId = getStringLike(gacha.id);
  const source = response?.items;
  const normalizedWishCardIds = [...new Set(wishCardIds.map((id) => id.trim()).filter(Boolean))];
  const configuredLotteryTypes = new Set(
    source && Array.isArray(source)
      ? source
          .map((item) => getObject(item))
          .map((item) => item && pickFirstString(item, ["lotteryType"]))
          .filter((lotteryType): lotteryType is string => lotteryType !== null)
          .map((lotteryType) => normalize(lotteryType))
          .filter((lotteryType): lotteryType is string => lotteryType !== null)
      : []
  );

  // The endpoint identifies the configured group and its selection segments,
  // while gachaDetails.isWish identifies the cards in that group. It does not
  // assign cards to first/second slots, so every wish card remains eligible for
  // each configured conditional segment; never infer membership from ordering.
  if (
    !expectedGachaId ||
    responseGachaId !== expectedGachaId ||
    !responseGroupId ||
    !Array.isArray(source) ||
    normalizedWishCardIds.length === 0 ||
    configuredLotteryTypes.size === 0
  ) {
    return [];
  }

  return source.flatMap((item): GachaRateChoiceWishGroup[] => {
    const object = getObject(item);
    if (!object) {
      return [];
    }

    if (getStringLike(object.groupId) !== responseGroupId) {
      return [];
    }

    return [
      {
        lotteryType: pickFirstString(object, ["lotteryType"]),
        selectCount: pickFirstNumber(object, ["selectCount"]),
        cardIds: normalizedWishCardIds
      }
    ];
  });
};

const getCardMetadata = (item: Record<string, unknown>): GachaProbabilityCardMetadata => ({
  title: pickFirstString(item, ["prefix"]),
  assetBundleName: pickFirstString(item, ["assetbundleName", "assetBundleName"]),
  attr: pickFirstString(item, ["attr", "attribute"]),
  rarityType: pickFirstString(item, ["rarityType", "cardRarityType", "card_rarity_type"]),
  initialSpecialTrainingStatus: pickFirstString(item, [
    "initialSpecialTrainingStatus",
    "initial_special_training_status"
  ])
});

const chunkCardIds = (cardIds: readonly string[]): string[][] => {
  const chunks: string[][] = [];

  for (let index = 0; index < cardIds.length; index += GACHA_CARD_METADATA_BATCH_SIZE) {
    chunks.push(cardIds.slice(index, index + GACHA_CARD_METADATA_BATCH_SIZE));
  }

  return chunks;
};

const parseBatchCardMetadata = (item: unknown): [string, GachaProbabilityCardMetadata] | null => {
  const card = getObject(item);
  if (!card) {
    return null;
  }

  const id = getStringLike(card.id);

  return id ? [id, getCardMetadata(card)] : null;
};

const fetchCardMetadata = async ({
  baseUrl,
  region,
  gacha
}: {
  baseUrl: string;
  region: string;
  gacha: GachaDetail;
}): Promise<ProbabilityCardMetadataResult> => {
  const cardIds = [
    ...new Set(
      gacha.gachaDetails
        .map((detail) => detail.cardId?.trim())
        .filter((cardId): cardId is string => Boolean(cardId))
    )
  ];
  const requestedCardIds = new Set(cardIds);
  const metadata = new Map<string, GachaProbabilityCardMetadata>();
  let failed = false;
  await Promise.all(
    chunkCardIds(cardIds).map(async (ids) => {
      try {
        const response = await getCardsByRegionBatch({
          baseUrl,
          path: { region },
          query: { ids: ids.join(",") }
        });
        if (response.error) {
          failed = true;
          return;
        }

        const responseRoot = getObject(response.data);
        const items = responseRoot && Array.isArray(responseRoot.items) ? responseRoot.items : [];
        for (const item of items) {
          const parsed = parseBatchCardMetadata(item);
          if (parsed && requestedCardIds.has(parsed[0])) {
            metadata.set(...parsed);
          }
        }
      } catch {
        // Missing metadata is retained below so each affected segment remains incomplete.
        failed = true;
      }
    })
  );

  const incompleteSegments = new Set<string>();
  for (const rate of gacha.gachaCardRarityRates) {
    const rarity = normalize(rate.cardRarityType);
    const lotteryType = normalize(rate.lotteryType);
    if (!rarity || !lotteryType) {
      continue;
    }

    const isWishSegment =
      lotteryType === "categorized_wish" || lotteryType.startsWith("rate_choice_");
    const missingCardMetadata = gacha.gachaDetails.some(
      (detail) =>
        detail.isWish === isWishSegment && (!detail.cardId || !metadata.has(detail.cardId))
    );
    if (missingCardMetadata) {
      incompleteSegments.add(`${rarity}\u0000${lotteryType}`);
    }
  }

  return { metadata, incompleteSegments, failed };
};

const buildGachaProbabilityResult = async ({
  baseUrl,
  region,
  gacha,
  rateChoiceWishes
}: {
  baseUrl: string;
  region: string;
  gacha: GachaDetail;
  rateChoiceWishes: unknown;
}): Promise<GachaProbabilityResult> => {
  const { metadata, incompleteSegments, failed } = await fetchCardMetadata({
    baseUrl,
    region,
    gacha
  });
  const wishCardIds = gacha.gachaDetails
    .filter((detail) => detail.isWish === true && detail.cardId)
    .map((detail) => detail.cardId as string);
  const rateChoiceWishGroups = getRateChoiceWishGroups(rateChoiceWishes, wishCardIds, gacha);

  return {
    payload: {
      cards: buildGachaProbabilityCards({
        details: gacha.gachaDetails,
        rates: gacha.gachaCardRarityRates,
        metadata,
        incompleteSegments,
        rateChoiceWishGroups,
        wishSelectCount: gacha.wishSelectCount
      })
    },
    complete: !failed && incompleteSegments.size === 0
  };
};

export const buildGachaProbabilityPayload = async (
  args: Parameters<typeof buildGachaProbabilityResult>[0]
): Promise<GachaProbabilityPayload> => (await buildGachaProbabilityResult(args)).payload;

const fetchRateChoiceWishes = async ({
  baseUrl,
  region,
  gachaId
}: {
  baseUrl: string;
  region: string;
  gachaId: string;
}): Promise<unknown> => {
  const response = await getGachasByRegionByIdRateChoiceWishes({
    baseUrl,
    path: { region, id: gachaId }
  });
  if (response.error) {
    throw new Error("Failed to load rate-choice gacha wishes.");
  }

  // A successful but malformed response is intentionally passed to the
  // domain validator, which reports invalid-rate-choice without inventing
  // card membership or probabilities.
  return response.data;
};

const loadGachaProbabilityPayloadUncached = async ({
  baseUrl,
  region,
  gachaId
}: {
  baseUrl: string;
  region: string;
  gachaId: string;
}): Promise<GachaProbabilityResult | null> => {
  const gachaResponse = await getGachasByRegionById({
    baseUrl,
    path: { region, id: gachaId }
  });
  if (gachaResponse.error) {
    return null;
  }

  const gacha = parseGachaDetail(gachaResponse.data);
  if (!gacha) {
    return null;
  }

  const hasRateChoiceRates = gacha.gachaCardRarityRates.some((rate) =>
    normalize(rate.lotteryType)?.startsWith("rate_choice_")
  );
  const rateChoiceWishes = hasRateChoiceRates
    ? await fetchRateChoiceWishes({ baseUrl, region, gachaId })
    : null;
  return buildGachaProbabilityResult({ baseUrl, region, gacha, rateChoiceWishes });
};

const getProbabilityCacheKey = ({
  baseUrl,
  region,
  gachaId
}: {
  baseUrl: string;
  region: string;
  gachaId: string;
}): string => `${baseUrl}\u0000${region}\u0000${gachaId}`;

const pruneProbabilityCache = (now: number): void => {
  for (const [key, entry] of probabilityCache) {
    if (entry.expiresAt <= now) {
      probabilityCache.delete(key);
    }
  }

  while (probabilityCache.size > GACHA_PROBABILITY_CACHE_MAX_ENTRIES) {
    const oldestKey = probabilityCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    probabilityCache.delete(oldestKey);
  }
};

/**
 * The probabilities of one gacha, or null when it does not exist. Only a complete payload is
 * kept in the in-process cache; for one built while card metadata failed to load,
 * `onIncomplete` is called, so a caller can keep it out of the edge cache too.
 */
export const loadGachaProbabilityPayload = async ({
  onIncomplete = () => {},
  ...args
}: {
  baseUrl: string;
  region: string;
  gachaId: string;
  onIncomplete?: () => void;
}): Promise<GachaProbabilityPayload | null> => {
  const key = getProbabilityCacheKey(args);
  const now = Date.now();
  pruneProbabilityCache(now);

  const cached = probabilityCache.get(key);
  if (cached) {
    // Refresh insertion order so active entries are less likely to be evicted
    // when the bounded cache reaches its capacity.
    probabilityCache.delete(key);
    probabilityCache.set(key, cached);
    return cached.payload;
  }

  const report = (result: GachaProbabilityResult | null): GachaProbabilityPayload | null => {
    if (result && !result.complete) onIncomplete();
    return result?.payload ?? null;
  };

  const existingRequest = probabilityInFlight.get(key);
  if (existingRequest) {
    return report(await existingRequest);
  }

  // Keep in-flight state bounded too. Requests beyond this small cap still
  // complete normally, but are deliberately not retained for coalescing.
  if (probabilityInFlight.size >= GACHA_PROBABILITY_CACHE_MAX_ENTRIES) {
    return report(await loadGachaProbabilityPayloadUncached(args));
  }

  const request = loadGachaProbabilityPayloadUncached(args);
  probabilityInFlight.set(key, request);

  try {
    const result = await request;
    if (result?.complete) {
      probabilityCache.set(key, {
        expiresAt: Date.now() + GACHA_PROBABILITY_CACHE_TTL_MS,
        payload: result.payload
      });
      pruneProbabilityCache(Date.now());
    }
    return report(result);
  } finally {
    if (probabilityInFlight.get(key) === request) {
      probabilityInFlight.delete(key);
    }
  }
};
