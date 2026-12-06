import { describe, expect, it } from "vitest";
import { orderEventsOngoingFirst } from "./event-list-order.js";

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;

const event = (id: string, startAt: number | null, endAt: number | null) => ({
  id,
  startAt,
  endAt
});

describe("orderEventsOngoingFirst", () => {
  it("moves running events to the front and keeps each group's order", () => {
    const items = [
      event("ended", now - 3 * day, now - day),
      event("running", now - day, now + day),
      event("upcoming", now + day, now + 2 * day),
      event("also-running", now - 2 * day, now + 2 * day)
    ];

    expect(orderEventsOngoingFirst(items, now).map((item) => item.id)).toEqual([
      "running",
      "also-running",
      "ended",
      "upcoming"
    ]);
  });

  it("counts an event without a start but with a future end as running", () => {
    const items = [event("ended", now - 3 * day, now - day), event("no-start", null, now + day)];

    expect(orderEventsOngoingFirst(items, now)[0]?.id).toBe("no-start");
  });

  it("does not count an event as running exactly at its end", () => {
    const items = [event("other", now - 3 * day, now - day), event("at-end", now - day, now)];

    expect(orderEventsOngoingFirst(items, now).map((item) => item.id)).toEqual(["other", "at-end"]);
  });

  it("counts an event as running exactly at its start", () => {
    const items = [event("other", now - 3 * day, now - day), event("at-start", now, now + day)];

    expect(orderEventsOngoingFirst(items, now)[0]?.id).toBe("at-start");
  });
});
