import { getTrackerCountdown } from "#tools/lib/tracker-countdown.js";
import type { TrackerDateValue } from "#tools/lib/tracker-phase.js";

export type RegionCountdownLabels = Readonly<{
  endsIn: string;
  startsIn: string;
  ended: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}>;

export type RegionCountdownEvent = Readonly<{
  startAt: TrackerDateValue;
  aggregateAt: TrackerDateValue;
  closedAt: TrackerDateValue;
}>;

export const formatRegionCountdown = (
  event: RegionCountdownEvent,
  now: number,
  labels: RegionCountdownLabels
): string => {
  const countdown = getTrackerCountdown({
    startAt: event.startAt,
    aggregateAt: event.aggregateAt,
    closedAt: event.closedAt,
    now
  });
  if (!countdown) return labels.ended;
  const { days, hours, minutes, seconds } = countdown.values;
  const pad = (value: number): string => String(value).padStart(2, "0");
  const time = `${days}${labels.day} ${pad(hours)}${labels.hour} ${pad(minutes)}${labels.minute} ${pad(seconds)}${labels.second}`;
  return `${countdown.mode === "ends" ? labels.endsIn : labels.startsIn} ${time}`;
};
