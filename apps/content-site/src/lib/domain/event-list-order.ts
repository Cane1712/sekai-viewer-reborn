import { getCurrentEventTiming } from "#lib/domain/current-event-stage.js";

type ScheduledEvent = {
  startAt: string | number | null;
  endAt: string | number | null;
};

/** Running events first, each group in its original order; the chip uses the same rule. */
export const orderEventsOngoingFirst = <T extends ScheduledEvent>(
  items: readonly T[],
  nowMs: number
): T[] => {
  const ongoing: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    const isOngoing = getCurrentEventTiming(item.startAt, item.endAt, nowMs).phase === "ongoing";
    (isOngoing ? ongoing : rest).push(item);
  }
  return [...ongoing, ...rest];
};
