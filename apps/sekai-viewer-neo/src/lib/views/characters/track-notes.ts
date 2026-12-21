// The notes on a character's track (`CharacterTrack.svelte`): the last year and the next month,
// new cards as short notes (cards out the same day share one) and the events with the character
// on their banner as long notes.
import type { CardListItem } from "#lib/server/loaders/cards.js";
import type { EventRow } from "#lib/server/loaders/events-list.js";

const DAY_MS = 86_400_000;

export type TrackRange = { readonly from: number; readonly to: number };

export const trackRange = (now: number): TrackRange => ({
  from: now - 365 * DAY_MS,
  to: now + 30 * DAY_MS
});

/** Where `time` falls on the track, in percent of its width. */
export const trackX = (time: number, range: TrackRange): number =>
  ((time - range.from) / (range.to - range.from)) * 100;

export type CardNote = {
  readonly at: number;
  readonly x: number;
  /** The cards out that day, in the order given. */
  readonly cards: readonly CardListItem[];
};

export const cardNotes = (cards: readonly CardListItem[], range: TrackRange): CardNote[] => {
  const byDay = new Map<number, CardListItem[]>();
  for (const card of cards) {
    const at = card.releaseAt;
    if (at === null || at < range.from || at > range.to) continue;
    const day = byDay.get(at);
    if (day) day.push(card);
    else byDay.set(at, [card]);
  }
  return [...byDay]
    .map(([at, day]) => ({ at, x: trackX(at, range), cards: day }))
    .sort((a, b) => a.at - b.at);
};

export type EventNote = {
  readonly event: EventRow;
  readonly x: number;
  /** Its length on the track, in percent (at least 1). */
  readonly width: number;
};

export const eventNotes = (events: readonly EventRow[], range: TrackRange): EventNote[] =>
  events
    .filter(
      (event) =>
        event.startAt !== null &&
        event.aggregateAt !== null &&
        event.aggregateAt >= range.from &&
        event.startAt <= range.to
    )
    .map((event) => {
      const start = Math.max(0, trackX(event.startAt ?? range.from, range));
      const end = Math.min(100, trackX(event.aggregateAt ?? range.to, range));
      const width = Math.max(1, end - start);
      // A note made wider than its event stays inside the track.
      return { event, x: Math.min(start, 100 - width), width };
    });

/** Which way a note's tooltip opens, so it stays on the track near either end. */
export const tipSide = (x: number): "start" | "center" | "end" => {
  if (x < 20) return "start";
  if (x > 80) return "end";
  return "center";
};
