// Card data the master API does not serve, read from the raw master tables. `cards` and
// `resourceBoxes` are tens of megabytes, so only their reduced form is cached (an hour; a
// failure for a minute).
import {
  fetchRawMasterTable,
  getRawMasterTableUrl,
  isRawMasterRegion,
  type RawMasterRegion
} from "./master-db-raw.js";

const CACHE_TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;

type CacheEntry = { expiresAt: number; value: unknown };
const reducedCache = new Map<string, CacheEntry>();
const reducedInFlight = new Map<string, Promise<unknown>>();

const loadReduced = async <T>(key: string, load: () => Promise<T | null>): Promise<T | null> => {
  const now = Date.now();
  const cached = reducedCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value as T | null;
  const pending = reducedInFlight.get(key);
  if (pending) return pending as Promise<T | null>;

  const request = (async () => {
    let value: T | null;
    try {
      value = await load();
    } catch {
      value = null;
    }
    reducedCache.set(key, {
      expiresAt: Date.now() + (value === null ? FAILURE_TTL_MS : CACHE_TTL_MS),
      value
    });
    return value;
  })();
  reducedInFlight.set(key, request);
  try {
    return await request;
  } finally {
    reducedInFlight.delete(key);
  }
};

/** A large table, fetched once for a reduction and not cached as a whole. */
const fetchLargeTable = async (region: RawMasterRegion, table: string): Promise<unknown> => {
  const response = await fetch(getRawMasterTableUrl(region, table), {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });
  if (!response.ok) return null;
  return (await response.json()) as unknown;
};

const asObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const asNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const asString = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const toRawRegion = (region: string): RawMasterRegion | null =>
  isRawMasterRegion(region) ? region : null;

export type CardRawExtra = {
  /** The list's sort power: max level parameters, both side stories and special training. */
  power: number;
  specialTrainingSkillId: number | null;
  specialTrainingSkillName: string | null;
};

const TRAINABLE = new Set(["rarity_3", "rarity_4"]);

/** The three parameters at one level, from either the array (JP/EN) or the dict (TW/KR/CN) form. */
export const cardParametersAtLevel = (
  cardParameters: unknown,
  level: number
): [number, number, number] => {
  const sums: [number, number, number] = [0, 0, 0];
  if (Array.isArray(cardParameters)) {
    for (const value of cardParameters) {
      const node = asObject(value);
      if (!node || asNumber(node.cardLevel) !== level) continue;
      const index = ["param1", "param2", "param3"].indexOf(String(node.cardParameterType));
      if (index >= 0) sums[index] += asNumber(node.power) ?? 0;
    }
    return sums;
  }
  const dict = asObject(cardParameters);
  if (dict) {
    (["param1", "param2", "param3"] as const).forEach((key, index) => {
      sums[index] = asNumber(asArray(dict[key])[level - 1]) ?? 0;
    });
  }
  return sums;
};

const loadCardExtras = async (
  region: RawMasterRegion
): Promise<Map<number, CardRawExtra> | null> => {
  const [cards, rarities, episodes] = await Promise.all([
    fetchLargeTable(region, "cards"),
    fetchRawMasterTable(region, "cardRarities"),
    fetchRawMasterTable(region, "cardEpisodes")
  ]);
  if (!Array.isArray(cards)) return null;

  const maxLevelByRarity = new Map<string, number>();
  for (const row of rarities ?? []) {
    const rarity = asString(row.cardRarityType);
    const level = asNumber(row.trainingMaxLevel) ?? asNumber(row.maxLevel);
    if (rarity && level !== null) maxLevelByRarity.set(rarity, level);
  }
  const episodeBonus = new Map<number, number>();
  for (const row of episodes ?? []) {
    const cardId = asNumber(row.cardId);
    if (cardId === null) continue;
    const bonus =
      (asNumber(row.power1BonusFixed) ?? 0) +
      (asNumber(row.power2BonusFixed) ?? 0) +
      (asNumber(row.power3BonusFixed) ?? 0);
    episodeBonus.set(cardId, (episodeBonus.get(cardId) ?? 0) + bonus);
  }

  const extras = new Map<number, CardRawExtra>();
  for (const value of cards) {
    const card = asObject(value);
    const id = card ? asNumber(card.id) : null;
    if (!card || id === null) continue;
    const rarity = asString(card.cardRarityType) ?? "";
    const maxLevel = maxLevelByRarity.get(rarity) ?? 0;
    const params = cardParametersAtLevel(card.cardParameters, maxLevel);
    let power = params[0] + params[1] + params[2] + (episodeBonus.get(id) ?? 0);
    if (TRAINABLE.has(rarity)) {
      power +=
        (asNumber(card.specialTrainingPower1BonusFixed) ?? 0) +
        (asNumber(card.specialTrainingPower2BonusFixed) ?? 0) +
        (asNumber(card.specialTrainingPower3BonusFixed) ?? 0);
    }
    extras.set(id, {
      power,
      specialTrainingSkillId: asNumber(card.specialTrainingSkillId),
      specialTrainingSkillName: asString(card.specialTrainingSkillName)
    });
  }
  return extras;
};

/** Per card id; null when the raw table cannot be read (power sorts then fall back to id). */
export const fetchCardRawExtras = (region: string): Promise<Map<number, CardRawExtra> | null> => {
  const raw = toRawRegion(region);
  return raw ? loadReduced(`cards:${raw}`, () => loadCardExtras(raw)) : Promise.resolve(null);
};

export type CardRewardDetail = {
  resourceType: string;
  resourceId: number | null;
  resourceQuantity: number | null;
  resourceLevel: number | null;
  resourceAssetbundleName: string | null;
};

const KEPT_PURPOSES = new Set(["episode_reward", "master_lesson_reward"]);
type RewardBoxes = Map<string, CardRewardDetail[]>;
const boxKey = (purpose: string, id: number): string => `${purpose}:${id}`;

const toRewardDetail = (node: Record<string, unknown>): CardRewardDetail | null => {
  const resourceType = asString(node.resourceType);
  return resourceType
    ? {
        resourceType,
        resourceId: asNumber(node.resourceId),
        resourceQuantity: asNumber(node.resourceQuantity),
        resourceLevel: asNumber(node.resourceLevel),
        resourceAssetbundleName: asString(node.assetbundleName)
      }
    : null;
};

const reduceResourceBoxes = (rows: unknown[], boxes: RewardBoxes): void => {
  for (const value of rows) {
    const box = asObject(value);
    const purpose = box ? asString(box.resourceBoxPurpose) : null;
    const id = box ? asNumber(box.id) : null;
    if (!box || !purpose || id === null || !KEPT_PURPOSES.has(purpose)) continue;
    const details = asArray(box.details)
      .map((detail) => {
        const node = asObject(detail);
        return node ? toRewardDetail(node) : null;
      })
      .filter((detail): detail is CardRewardDetail => detail !== null);
    if (details.length > 0) boxes.set(boxKey(purpose, id), details);
  }
};

/** TW, KR and CN keep the details in a column table (`compactResourceBoxDetails`). */
const reduceCompactDetails = (table: unknown, boxes: RewardBoxes): void => {
  const root = asObject(table);
  const enums = asObject(root?.__ENUM__);
  if (!root || !enums) return;
  const purposes = asArray(enums.resourceBoxPurpose).map((value) => asString(value));
  const types = asArray(enums.resourceType).map((value) => asString(value));
  const ids = asArray(root.resourceBoxId);
  const purposeColumn = asArray(root.resourceBoxPurpose);
  const typeColumn = asArray(root.resourceType);
  const resourceIds = asArray(root.resourceId);
  const quantities = asArray(root.resourceQuantity);
  const levels = asArray(root.resourceLevel);
  for (let index = 0; index < ids.length; index++) {
    const purpose = purposes[asNumber(purposeColumn[index]) ?? -1] ?? null;
    const id = asNumber(ids[index]);
    const resourceType = types[asNumber(typeColumn[index]) ?? -1] ?? null;
    if (!purpose || id === null || !resourceType || !KEPT_PURPOSES.has(purpose)) continue;
    const key = boxKey(purpose, id);
    const list = boxes.get(key) ?? [];
    list.push({
      resourceType,
      resourceId: asNumber(resourceIds[index]),
      resourceQuantity: asNumber(quantities[index]),
      resourceLevel: asNumber(levels[index]),
      resourceAssetbundleName: null
    });
    boxes.set(key, list);
  }
};

const loadRewardBoxes = async (region: RawMasterRegion): Promise<RewardBoxes | null> => {
  const boxes: RewardBoxes = new Map();
  const rows = await fetchLargeTable(region, "resourceBoxes");
  if (Array.isArray(rows)) reduceResourceBoxes(rows, boxes);
  if (boxes.size === 0 && region !== "jp" && region !== "en") {
    reduceCompactDetails(await fetchLargeTable(region, "compactResourceBoxDetails"), boxes);
  }
  return Array.isArray(rows) || boxes.size > 0 ? boxes : null;
};

const fetchRewardBoxes = (region: string): Promise<RewardBoxes | null> => {
  const raw = toRawRegion(region);
  return raw
    ? loadReduced(`resourceBoxes:${raw}`, () => loadRewardBoxes(raw))
    : Promise.resolve(null);
};

/** A costume's thumbnail bundle, and the per-unit ones where a unit has its own (VS cards). */
type CostumeThumbnail = { default: string; byUnit: Record<string, string> | null };

/**
 * `costume3dModels` is tens of megabytes, so it is reduced to the costumes that JP's side
 * story and master rank boxes give. Costume ids and thumbnails are the same in every region
 * (other regions follow JP), and the TW table leaves most thumbnail names empty, so the JP
 * table answers for all regions.
 */
const loadCostumeThumbnails = async (): Promise<Map<number, CostumeThumbnail> | null> => {
  const [boxes, rows] = await Promise.all([
    fetchRewardBoxes("jp"),
    fetchLargeTable("jp", "costume3dModels")
  ]);
  if (!boxes || !Array.isArray(rows)) return null;
  const wanted = new Set<number>();
  for (const details of boxes.values()) {
    for (const detail of details) {
      if (detail.resourceType === "costume_3d" && detail.resourceId !== null) {
        wanted.add(detail.resourceId);
      }
    }
  }
  const byId = new Map<number, Record<string, string>>();
  for (const value of rows) {
    const row = asObject(value);
    const id = row ? asNumber(row.costume3dId) : null;
    const thumbnail = row ? asString(row.thumbnailAssetbundleName) : null;
    if (!row || id === null || !thumbnail || !wanted.has(id)) continue;
    const units = byId.get(id) ?? {};
    units[asString(row.unit) ?? ""] = thumbnail;
    byId.set(id, units);
  }
  const thumbnails = new Map<number, CostumeThumbnail>();
  for (const [id, units] of byId) {
    const names = Object.values(units);
    const fallback = units.piapro ?? names[0]!;
    thumbnails.set(id, {
      default: fallback,
      byUnit: names.every((name) => name === fallback) ? null : units
    });
  }
  return thumbnails;
};

const fetchCostumeThumbnails = (): Promise<Map<number, CostumeThumbnail> | null> =>
  loadReduced("costumeThumbnails", loadCostumeThumbnails);

/**
 * The reward boxes of one purpose. `unit` picks the costume thumbnail of costume rewards: the
 * card's support unit, else the character's unit, else the piapro one.
 */
export const fetchCardRewardBoxes = async (
  region: string,
  purpose: "episode_reward" | "master_lesson_reward",
  ids: readonly number[],
  unit: string | null = null
): Promise<Record<number, CardRewardDetail[]>> => {
  const boxes = await fetchRewardBoxes(region);
  const found = ids.map((id) => [id, boxes?.get(boxKey(purpose, id)) ?? []] as const);
  const hasCostume = found.some(([, details]) =>
    details.some((detail) => detail.resourceType === "costume_3d")
  );
  const thumbnails = hasCostume ? await fetchCostumeThumbnails() : null;
  return Object.fromEntries(
    found.map(([id, details]) => [
      id,
      details.map((detail) => {
        if (detail.resourceType !== "costume_3d" || detail.resourceId === null) return detail;
        const thumbnail = thumbnails?.get(detail.resourceId);
        if (!thumbnail) return detail;
        return {
          ...detail,
          resourceAssetbundleName:
            (unit ? thumbnail.byUnit?.[unit] : undefined) ?? thumbnail.default
        };
      })
    ])
  );
};

export type CardMasterLesson = {
  masterRank: number;
  power: [number, number, number];
  costs: {
    resourceId: number;
    quantity: number;
    unit: string | null;
    characterId: number | null;
  }[];
};

/** The master lessons of one rarity, by rank. */
export const fetchCardMasterLessons = async (
  region: string,
  rarityType: string
): Promise<CardMasterLesson[]> => {
  const raw = toRawRegion(region);
  const rows = raw ? await fetchRawMasterTable(raw, "masterLessons") : null;
  return (rows ?? [])
    .filter((row) => row.cardRarityType === rarityType)
    .map((row) => ({
      masterRank: asNumber(row.masterRank) ?? 0,
      power: [
        asNumber(row.power1BonusFixed) ?? 0,
        asNumber(row.power2BonusFixed) ?? 0,
        asNumber(row.power3BonusFixed) ?? 0
      ] as [number, number, number],
      costs: asArray(row.costs).flatMap((value) => {
        const cost = asObject(value);
        const resourceId = cost ? asNumber(cost.resourceId) : null;
        if (!cost || resourceId === null || cost.resourceType !== "material") return [];
        return [
          {
            resourceId,
            quantity: asNumber(cost.quantity) ?? 0,
            unit: asString(cost.unit),
            characterId: asNumber(cost.characterId)
          }
        ];
      })
    }))
    .sort((left, right) => left.masterRank - right.masterRank);
};

/** Master rank → reward box id for one card. */
export const fetchCardMasterLessonRewards = async (
  region: string,
  cardId: number
): Promise<{ masterRank: number; resourceBoxId: number }[]> => {
  const raw = toRawRegion(region);
  const rows = raw ? await fetchRawMasterTable(raw, "masterLessonRewards") : null;
  return (rows ?? []).flatMap((row) => {
    const masterRank = asNumber(row.masterRank);
    const resourceBoxId = asNumber(row.resourceBoxId);
    return asNumber(row.cardId) === cardId && masterRank !== null && resourceBoxId !== null
      ? [{ masterRank, resourceBoxId }]
      : [];
  });
};

export type CardEpisodeItems = {
  costs: { resourceId: number; quantity: number }[];
  rewardBoxIds: number[];
};

/** Side story id → its material costs and reward box ids, for one card. */
export const fetchCardEpisodeItems = async (
  region: string,
  cardId: number
): Promise<Record<string, CardEpisodeItems>> => {
  const raw = toRawRegion(region);
  const rows = raw ? await fetchRawMasterTable(raw, "cardEpisodes") : null;
  const items: Record<string, CardEpisodeItems> = {};
  for (const row of rows ?? []) {
    const id = asNumber(row.id);
    if (id === null || asNumber(row.cardId) !== cardId) continue;
    items[String(id)] = {
      costs: asArray(row.costs).flatMap((value) => {
        const cost = asObject(value);
        const resourceId = cost ? asNumber(cost.resourceId) : null;
        if (!cost || resourceId === null) return [];
        return [{ resourceId, quantity: asNumber(cost.quantity) ?? 0 }];
      }),
      rewardBoxIds: asArray(row.rewardResourceBoxIds).flatMap((value) => {
        const boxId = asNumber(value);
        return boxId === null ? [] : [boxId];
      })
    };
  }
  return items;
};

/** The song whose 3DMV has a special cut-in for this card. */
export const fetchCardCutInMusicId = async (
  region: string,
  cardId: number
): Promise<number | null> => {
  const raw = toRawRegion(region);
  const rows = raw ? await fetchRawMasterTable(raw, "another3dmvCutIns") : null;
  const row = (rows ?? []).find((entry) => asNumber(entry.cardId) === cardId);
  return row ? asNumber(row.musicId) : null;
};

/** One skill row as the API shapes it (`skills` table). */
export const fetchRawSkill = async (
  region: string,
  skillId: number
): Promise<Record<string, unknown> | null> => {
  const raw = toRawRegion(region);
  const rows = raw ? await fetchRawMasterTable(raw, "skills") : null;
  return (rows ?? []).find((row) => asNumber(row.id) === skillId) ?? null;
};

export const fetchMaterialNames = async (
  region: string,
  ids: readonly number[]
): Promise<Record<number, string>> => {
  const raw = toRawRegion(region);
  const rows = raw && ids.length > 0 ? await fetchRawMasterTable(raw, "materials") : null;
  const wanted = new Set(ids);
  const names: Record<number, string> = {};
  for (const row of rows ?? []) {
    const id = asNumber(row.id);
    const name = asString(row.name);
    if (id !== null && name && wanted.has(id)) names[id] = name;
  }
  return names;
};
