import {
  getEventBackgroundAssetURL,
  getEventBannerAssetURL,
  getEventLogoAssetURL
} from "#lib/assets/index.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { toTimestampMs } from "#lib/time/date-time.js";

export type CurrentEventPhase = "upcoming" | "ongoing" | "ended";

export type CurrentEventTiming = Readonly<{
  phase: CurrentEventPhase;
  /** Time left until the start (upcoming) or the end (ongoing); 0 once ended. */
  remainingMs: number;
  /** Whole percent of the schedule that has passed, or null when it cannot be computed. */
  elapsedPercent: number | null;
}>;

export type CountdownUnit = "day" | "hour" | "minute" | "second";

export type CountdownPart = Readonly<{ unit: CountdownUnit; value: number }>;

/** The event art the home page stage draws: the screen backdrop, the logo, and the banner. */
export type CurrentEventStageArt = Readonly<{
  background: string;
  logo: string;
  banner: string;
}>;

/**
 * `art`: backdrop and logo; `banner`: the home banner inside the same card, used when
 * the backdrop or logo fails; `plain`: no artwork at all.
 */
export type CurrentEventStageMode = "art" | "banner" | "plain";

const DAY_MS = 86_400_000;

export const getCurrentEventTiming = (
  startAt: string | number | null,
  endAt: string | number | null,
  nowMs: number
): CurrentEventTiming => {
  const startMs = toTimestampMs(startAt);
  const endMs = toTimestampMs(endAt);

  if (startMs !== null && nowMs < startMs) {
    return { phase: "upcoming", remainingMs: startMs - nowMs, elapsedPercent: 0 };
  }

  if (endMs !== null && nowMs < endMs) {
    const elapsedPercent =
      startMs !== null && endMs > startMs
        ? Math.min(100, Math.max(0, Math.floor(((nowMs - startMs) / (endMs - startMs)) * 100)))
        : null;
    return { phase: "ongoing", remainingMs: endMs - nowMs, elapsedPercent };
  }

  return { phase: "ended", remainingMs: 0, elapsedPercent: endMs === null ? null : 100 };
};

/** Days, hours, and minutes; under a day, hours, minutes, and seconds. */
export const getCountdownParts = (remainingMs: number): CountdownPart[] => {
  const totalSeconds = Math.floor(Math.max(0, remainingMs) / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return remainingMs >= DAY_MS
    ? [
        { unit: "day", value: days },
        { unit: "hour", value: hours },
        { unit: "minute", value: minutes }
      ]
    : [
        { unit: "hour", value: hours },
        { unit: "minute", value: minutes },
        { unit: "second", value: seconds }
      ];
};

export const getCurrentEventStageArt = (
  assetBundleName: string | null,
  region: SupportedRegion
): CurrentEventStageArt | null => {
  const bundle = assetBundleName?.trim();
  if (!bundle) {
    return null;
  }

  return {
    background: getEventBackgroundAssetURL(bundle, region),
    logo: getEventLogoAssetURL(bundle, region),
    banner: getEventBannerAssetURL(bundle, region)
  };
};

export const getCurrentEventStageMode = (
  art: CurrentEventStageArt | null,
  artFailed: boolean
): CurrentEventStageMode => {
  if (!art) {
    return "plain";
  }

  return artFailed ? "banner" : "art";
};
