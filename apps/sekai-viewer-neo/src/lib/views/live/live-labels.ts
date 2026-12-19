// Label keys of virtual live values (packages/i18n-source/sekai-viewer-neo/live.json) and the
// time helpers the live layer shows its shows with.
import { zoneOffset } from "@platform/sekai-domain";
import { formatMonthDay, formatTime } from "#lib/format.js";

export const liveTypeLabelKeys: Readonly<Record<string, { readonly labelKey: string }>> = {
  normal: { labelKey: "live.type.normal" },
  beginner: { labelKey: "live.type.beginner" },
  cheerful_carnival: { labelKey: "live.type.cheerful_carnival" },
  streaming: { labelKey: "live.type.streaming" },
  solo_virtual_live: { labelKey: "live.type.solo_virtual_live" },
  virtual_message: { labelKey: "live.type.virtual_message" },
  archive: { labelKey: "live.type.archive" }
};

export const liveTypeKey = (type: string | null | undefined): string =>
  liveTypeLabelKeys[type ?? ""]?.labelKey ?? "live.type.other";

export const rewardItemKeys: Readonly<Record<string, { readonly labelKey: string }>> = {
  jewel: { labelKey: "live.reward.jewel" },
  virtual_coin: { labelKey: "live.reward.virtual_coin" },
  coin: { labelKey: "live.reward.coin" }
};

/** The visitor's own time zone, or undefined on the server. */
export const localTimeZone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

/** "UTC+8", "UTC+5:30" or "UTC−7" for a zone at `at`. */
export const utcLabel = (at: number, timeZone: string): string => {
  const offset = zoneOffset(at, timeZone);
  const sign = offset < 0 ? "−" : "+";
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
};

/** A show's time in `timeZone`, in the chosen clock (settings › Time). */
export const formatClock = (at: number, locale: string, timeZone: string): string =>
  formatTime(at, locale, timeZone);

/** A show's day in `timeZone`: the month and day in the chosen order, and the weekday. */
export const formatDay = (at: number, locale: string, timeZone: string): string =>
  `${formatMonthDay(at, locale, timeZone)} (${new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short"
  }).format(at)})`;

/** Days, hours and minutes until `end` (rounded up to the minute). */
export const timeLeft = (end: number, now: number) => {
  const minutes = Math.max(0, Math.ceil((end - now) / 60_000));
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60
  };
};
