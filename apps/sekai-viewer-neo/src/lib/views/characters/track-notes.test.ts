import { describe, expect, it } from "vitest";
import type { CardListItem } from "#lib/server/loaders/cards.js";
import type { EventRow } from "#lib/server/loaders/events-list.js";
import { cardNotes, eventNotes, tipSide, trackRange, trackX } from "./track-notes.js";

const DAY = 86_400_000;
const now = 1_000 * DAY;
const range = trackRange(now);
const card = (id: number, releaseAt: number | null) => ({ id, releaseAt }) as CardListItem;
const event = (id: number, startAt: number | null, aggregateAt: number | null) =>
  ({ id, startAt, aggregateAt }) as EventRow;

describe("trackRange and trackX", () => {
  it("spans the last year and the next month", () => {
    expect(range).toEqual({ from: now - 365 * DAY, to: now + 30 * DAY });
    expect(trackX(range.from, range)).toBe(0);
    expect(trackX(range.to, range)).toBe(100);
  });
});

describe("cardNotes", () => {
  it("keeps cards out within the track, oldest first, one note per day", () => {
    const notes = cardNotes(
      [
        card(1, now - 10 * DAY),
        card(2, now - 400 * DAY),
        card(3, now - 50 * DAY),
        card(4, null),
        card(5, now - 10 * DAY)
      ],
      range
    );
    expect(notes.map((note) => note.cards.map((item) => item.id))).toEqual([[3], [1, 5]]);
    expect(notes[1].x).toBeCloseTo(trackX(now - 10 * DAY, range));
  });
});

describe("eventNotes", () => {
  it("keeps events overlapping the track, clipped to it", () => {
    const notes = eventNotes(
      [
        event(1, now - 370 * DAY, now - 360 * DAY),
        event(2, now - 20 * DAY, now - 12 * DAY),
        event(3, now - 500 * DAY, now - 400 * DAY),
        event(4, null, now),
        event(5, now + 29 * DAY, now + 40 * DAY)
      ],
      range
    );
    expect(notes.map((note) => note.event.id)).toEqual([1, 2, 5]);
    expect(notes[0].x).toBe(0);
    expect(notes[2].x + notes[2].width).toBeCloseTo(100);
  });

  it("gives a short event at least 1 % of the width", () => {
    const [note] = eventNotes([event(1, now, now + 1000)], range);
    expect(note.width).toBe(1);
  });
});

describe("tipSide", () => {
  it("opens tooltips inward near the ends", () => {
    expect(tipSide(5)).toBe("start");
    expect(tipSide(50)).toBe("center");
    expect(tipSide(95)).toBe("end");
  });
});
