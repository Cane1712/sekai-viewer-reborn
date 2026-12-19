// Gachas of the master API (`/gachas/{region}/list`, `/gachas/{region}/{id}`): what a gacha is,
// when it runs and what it costs. The rate math lives in gacha-math.ts.
import { num, obj, objs, str, time } from "./values.js";

/** A rarity's share of a roll, as the API sends it: `rate` is a percentage (3 means 3 %). */
export type GachaRarityRate = {
  readonly rarity: string;
  readonly lotteryType: string;
  readonly rate: number;
};

/** One way to draw: a single pull, a ten-pull, the daily paid pull… */
export type GachaBehavior = {
  readonly id: number;
  /** `normal`, `over_rarity_3_once` (ten-pull with a ★3 guarantee), `once_a_day`… */
  readonly type: string;
  /** `any`, or `colorful_pass` for the pass holders' pull. */
  readonly spinnable: string | null;
  /** `jewel` (crystals), `paid_jewel`, `gacha_ticket`; null for a free pull. */
  readonly costType: string | null;
  readonly costQuantity: number | null;
  /** The ticket's asset name (`gacha_ticket`, `gacha_ticket_star4`…), for a ticket cost. */
  readonly costAssetBundleName: string | null;
  readonly spinCount: number;
  /** How many times it can be used (per day for daily pulls); null without a limit. */
  readonly executeLimit: number | null;
  readonly groupId: number | null;
  readonly priority: number | null;
};

export type GachaPoolEntry = { readonly cardId: number; readonly weight: number };

export type Gacha = {
  readonly id: number;
  readonly name: string;
  /** `ceil` (with an exchange), `normal`, `beginner`, `gift`… */
  readonly gachaType: string | null;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly endAt: number | null;
  /** The exchange item a pull gives ("gacha seal"); null when the gacha has no exchange. */
  readonly ceilItemId: number | null;
  readonly rates: readonly GachaRarityRate[];
  readonly behaviors: readonly GachaBehavior[];
  readonly pool: readonly GachaPoolEntry[];
  readonly pickupIds: readonly number[];
  readonly summary: string | null;
};

/** A gacha as lists show it. */
export type GachaListItem = Pick<
  Gacha,
  "id" | "name" | "gachaType" | "assetBundleName" | "startAt" | "endAt"
>;

export const toGachaListItem = (value: unknown): GachaListItem | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    gachaType: str(raw.gachaType),
    assetBundleName: str(raw.assetbundleName),
    startAt: time(raw.startAt),
    endAt: time(raw.endAt)
  };
};

const toBehavior = (raw: Record<string, unknown>): GachaBehavior | null => {
  const id = num(raw.id);
  const type = str(raw.gachaBehaviorType);
  if (id === null || type === null) return null;
  return {
    id,
    type,
    spinnable: str(raw.gachaSpinnableType),
    costType: str(raw.costResourceType),
    costQuantity: num(raw.costResourceQuantity),
    costAssetBundleName: str(raw.costResourceAssetbundleName),
    spinCount: Math.max(1, num(raw.spinCount) ?? 1),
    executeLimit: num(raw.executeLimit),
    groupId: num(raw.groupId),
    priority: num(raw.priority)
  };
};

/**
 * A gacha from `/gachas/{region}/{id}`, or null without an ID. The pool keeps one entry per
 * card of the normal roll (wish-only entries are left out); a card listed twice adds up.
 */
export const toGacha = (value: unknown): Gacha | null => {
  const item = toGachaListItem(value);
  const raw = obj(value);
  if (!item || !raw) return null;
  const weights = new Map<number, number>();
  for (const detail of objs(raw.gachaDetails)) {
    const cardId = num(detail.cardId);
    const weight = num(detail.weight);
    if (cardId === null || weight === null || weight <= 0 || detail.isWish === true) continue;
    weights.set(cardId, (weights.get(cardId) ?? 0) + weight);
  }
  return {
    ...item,
    ceilItemId: num(raw.gachaCeilItemId),
    rates: objs(raw.gachaCardRarityRates)
      .map((rate) => ({
        rarity: str(rate.cardRarityType) ?? "",
        lotteryType: str(rate.lotteryType) ?? "normal",
        rate: num(rate.rate) ?? 0
      }))
      .filter((rate) => rate.rarity !== "" && rate.rate > 0),
    behaviors: objs(raw.gachaBehaviors)
      .map(toBehavior)
      .filter((behavior): behavior is GachaBehavior => behavior !== null),
    pool: [...weights].map(([cardId, weight]) => ({ cardId, weight })),
    pickupIds: [
      ...new Set(
        objs(raw.gachaPickups)
          .map((pickup) => num(pickup.cardId))
          .filter((id): id is number => id !== null)
      )
    ],
    summary: str(obj(raw.gachaInformation)?.summary)
  };
};

/** The game ends permanent gachas (and lives) at a placeholder date far in the future. */
export const isPermanentEnd = (endAt: number | null): boolean =>
  endAt !== null && new Date(endAt).getUTCFullYear() >= 2090;

export type GachaStatus = "upcoming" | "ongoing" | "ended";

/** Before the start, until the end (exclusive), or after it. */
export const gachaStatus = (
  startAt: number | null,
  endAt: number | null,
  now: number
): GachaStatus => {
  if (startAt !== null && now < startAt) return "upcoming";
  if (endAt !== null && now >= endAt) return "ended";
  return "ongoing";
};

export const gachaKinds = [
  "limited",
  "colorful_festival",
  "bloom_festival",
  "birthday",
  "unit_event",
  "collaboration",
  "beginner",
  "gift",
  "permanent",
  "other"
] as const;
export type GachaKind = (typeof gachaKinds)[number];

/** The gacha's kind, from its type and the supply types of its pick-up cards. */
export const gachaKind = (gachaType: string | null, supplyTypes: readonly string[]): GachaKind => {
  if (gachaType === "beginner") return "beginner";
  if (gachaType === "gift") return "gift";
  const has = (type: string): boolean => supplyTypes.includes(type);
  if (has("bloom_festival_limited")) return "bloom_festival";
  if (has("colorful_festival_limited")) return "colorful_festival";
  if (has("collaboration_limited")) return "collaboration";
  if (has("unit_event_limited")) return "unit_event";
  if (has("birthday")) return "birthday";
  if (has("term_limited")) return "limited";
  return gachaType === "ceil" ? "permanent" : "other";
};

/**
 * A card's character from its asset bundle name: the game names card bundles
 * `res<character, 3 digits>_no<number>` (`res012_no058` is character 12).
 */
export const characterIdFromCardBundle = (bundle: string | null | undefined): number | null => {
  const match = /^res(\d{3})_no\d+/.exec(bundle ?? "");
  const id = match ? Number(match[1]) : 0;
  return id >= 1 && id <= 26 ? id : null;
};

/** The few card fields a gacha pool needs, from `/cards/{region}/batch` or a card object. */
export type GachaCardMeta = {
  readonly id: number;
  readonly prefix: string;
  readonly assetBundleName: string | null;
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly characterId: number | null;
};

export const toGachaCardMeta = (value: unknown): GachaCardMeta | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const assetBundleName = str(raw.assetbundleName);
  return {
    id,
    prefix: str(raw.prefix) ?? "",
    assetBundleName,
    attr: str(raw.attr),
    rarity: str(obj(raw.cardRarity)?.cardRarityType) ?? str(raw.rarityType),
    characterId:
      num(obj(raw.character)?.id) ??
      num(raw.characterId) ??
      characterIdFromCardBundle(assetBundleName)
  };
};

const EXCHANGE_COST_MARK = "枚消費して";
const EXCHANGE_MARK = "メンバーと交換";
const isDigit = (char: string | undefined): boolean =>
  char !== undefined && char >= "0" && char <= "9";

/**
 * Seals a card exchange costs, when the gacha's summary says so ("…シールを300枚消費して…メンバー
 * と交換"). The API has no field for it; null when the text does not say.
 */
export const exchangeCostFromSummary = (summary: string | null): number | null => {
  if (!summary) return null;
  for (const line of summary.split("\n")) {
    const cost = line.indexOf(EXCHANGE_COST_MARK);
    if (cost < 0 || !line.includes(EXCHANGE_MARK, cost + EXCHANGE_COST_MARK.length)) continue;
    // Walks back over the digits before the mark, without a regex that scans each start.
    let start = cost;
    while (start > 0 && isDigit(line[start - 1])) start -= 1;
    if (start < cost) return Number(line.slice(start, cost));
  }
  return null;
};

/** What one pull costs in crystals: the regular crystal ten-pull (or single) without a limit. */
export const crystalsPerPull = (behaviors: readonly GachaBehavior[]): number | null => {
  const open = behaviors.filter(
    (behavior) =>
      behavior.costType === "jewel" &&
      behavior.costQuantity !== null &&
      behavior.costQuantity > 0 &&
      behavior.executeLimit === null
  );
  const best = open.sort((a, b) => b.spinCount - a.spinCount)[0];
  return best ? (best.costQuantity ?? 0) / best.spinCount : null;
};
