import { getCardSmallAssetURL } from "#lib/assets/index.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { toTimestampMs } from "#lib/time/date-time.js";
import { resolveCardTrained, type CardTrainingMetadata } from "@platform/ui-shell/card-thumbnail";
import type { DateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import {
  formatShortDate as formatShortDateMs,
  formatShortDateRange as formatShortDateRangeMs,
  isPermanentEnd as isPermanentEndMs
} from "@platform/ui-shell/short-date";

/** Latest cards shown as one row of landscape art tiles. */
export const HOME_LATEST_CARD_COUNT = 4;

/** News rows listed on the home page. */
export const HOME_NEWS_COUNT = 5;

export type LatestCardArt = Readonly<{ src: string | null; fallbackSrc: string | null }>;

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

/** Month and day, such as `12/06` in `en`, plus the year outside the current one; null when the value is not a date. */
export const formatShortDate = (
  value: string | number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  nowMs: number = Date.now()
): string | null => formatShortDateMs(toTimestampMs(value), locale, preferences, nowMs);

/** Game data gives gachas without an end an end date in 2099; any end from 2090 on means none. */
export const isPermanentEnd = (endAt: string | number | null): boolean =>
  isPermanentEndMs(toTimestampMs(endAt));

/**
 * `start – end` in month/day form (with years outside the current one), or `start – Permanent`
 * when the end is a placeholder far-future date; null unless both ends are dates.
 */
export const formatShortDateRange = (
  startAt: string | number | null,
  endAt: string | number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  permanentLabel: string,
  nowMs: number = Date.now()
): string | null =>
  formatShortDateRangeMs(
    toTimestampMs(startAt),
    toTimestampMs(endAt),
    locale,
    preferences,
    permanentLabel,
    nowMs
  );
