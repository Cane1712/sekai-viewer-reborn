// When an event runs, for lists (client-safe; the loaders use it too).

type Period = { readonly startAt: number | null; readonly aggregateAt: number | null };

/** Whole days an event runs, from its start to the end of its ranking. */
export const eventDays = (event: Period): number | null =>
  event.startAt !== null && event.aggregateAt !== null
    ? Math.max(1, Math.round((event.aggregateAt - event.startAt) / 86_400_000))
    : null;

/** Whether the event's ranking is running at `now`. */
export const isOngoing = (event: Period, now: number): boolean =>
  event.startAt !== null &&
  event.aggregateAt !== null &&
  event.startAt <= now &&
  now < event.aggregateAt;
