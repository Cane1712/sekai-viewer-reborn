import { getCardSmallAssetURL } from "#lib/assets/index.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { toTimestampMs } from "#lib/time/date-time.js";
import {
  resolveCardRarityCount,
  resolveCardTrained,
  type CardTrainingMetadata
} from "@platform/ui-shell/card-thumbnail";

/** Latest cards shown as one row of landscape art tiles. */
export const HOME_LATEST_CARD_COUNT = 4;

/** News rows listed on the home page. */
export const HOME_NEWS_COUNT = 5;

export type LatestCardArt = Readonly<{ src: string | null; fallbackSrc: string | null }>;

/** Static app paths (under `static/`) for the rarity chip on a card art tile. */
export type LatestCardRarity = Readonly<{ iconPath: string; count: number }>;

/**
 * Landscape `member_small` art. JP is the primary source because it has every card;
 * other regions fall back to their own bucket, as the thumbnails do.
 */
export const getLatestCardArt = (
  card: CardTrainingMetadata & { assetBundleName: string | null },
  region: SupportedRegion
): LatestCardArt => {
  const bundle = card.assetBundleName?.trim();
  if (!bundle) {
    return { src: null, fallbackSrc: null };
  }

  const trained = resolveCardTrained(card);
  return {
    src: getCardSmallAssetURL(bundle, trained, "jp"),
    fallbackSrc: region === "jp" ? null : getCardSmallAssetURL(bundle, trained, region)
  };
};

export const getLatestCardRarity = (card: CardTrainingMetadata): LatestCardRarity | null => {
  if (card.rarityType === "rarity_birthday") {
    return { iconPath: "card_rarity/rarity_birthday.png", count: 1 };
  }

  const count = resolveCardRarityCount(card.rarityType);
  if (count === 0) {
    return null;
  }

  return {
    iconPath: resolveCardTrained(card)
      ? "card_rarity/rarity_star_afterTraining.png"
      : "card_rarity/rarity_star_normal.png",
    count
  };
};

const ATTRIBUTES = new Set(["cool", "cute", "happy", "mysterious", "pure"]);

export const getLatestCardAttrIconPath = (attr: string | null): string | null =>
  attr && ATTRIBUTES.has(attr) ? `card_attr/icon_attribute_${attr}_64.png` : null;

/** Month and day, such as `12/06` in `en`, plus the year outside the current one; null when the value is not a date. */
export const formatShortDate = (
  value: string | number | null,
  locale: string,
  nowMs: number = Date.now()
): string | null => {
  const timestamp = toTimestampMs(value);
  if (timestamp === null) {
    return null;
  }

  // Month/day alone is ambiguous once the date falls in another year.
  const showYear = new Date(timestamp).getFullYear() !== new Date(nowMs).getFullYear();
  return new Intl.DateTimeFormat(locale, {
    ...(showYear ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit"
  }).format(timestamp);
};

/** Game data gives gachas without an end an end date in 2099; any end from this year on means none. */
const PERMANENT_END_YEAR = 2090;

const isPermanentEnd = (endAt: string | number | null): boolean => {
  const timestamp = toTimestampMs(endAt);
  return timestamp !== null && new Date(timestamp).getUTCFullYear() >= PERMANENT_END_YEAR;
};

/**
 * `start – end` in month/day form (with years outside the current one), or `start – Permanent`
 * when the end is a placeholder far-future date; null unless both ends are dates.
 */
export const formatShortDateRange = (
  startAt: string | number | null,
  endAt: string | number | null,
  locale: string,
  permanentLabel: string,
  nowMs: number = Date.now()
): string | null => {
  const start = formatShortDate(startAt, locale, nowMs);
  const end = isPermanentEnd(endAt) ? permanentLabel : formatShortDate(endAt, locale, nowMs);
  return start && end ? `${start} – ${end}` : null;
};
