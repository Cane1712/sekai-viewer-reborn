import { describe, expect, it } from "vitest";
import { formatRegionCountdown } from "./region-events";

const labels = {
  endsIn: "Ends in",
  startsIn: "Starts in",
  ended: "Event has ended",
  day: "d",
  hour: "h",
  minute: "m",
  second: "s"
};

const event = {
  startAt: "2026-01-02T00:00:00.000Z",
  aggregateAt: "2026-01-03T01:02:03.000Z",
  closedAt: null
};

describe("formatRegionCountdown", () => {
  it("counts down to the aggregation of a running event", () => {
    expect(formatRegionCountdown(event, Date.parse(event.startAt), labels)).toBe(
      "Ends in 1d 01h 02m 03s"
    );
  });

  it("counts down to the start of an event that has not begun", () => {
    expect(formatRegionCountdown(event, Date.parse("2026-01-01T23:59:58.000Z"), labels)).toBe(
      "Starts in 0d 00h 00m 02s"
    );
  });

  it("shows the ended text after aggregation", () => {
    expect(formatRegionCountdown(event, Date.parse("2026-01-04T00:00:00.000Z"), labels)).toBe(
      "Event has ended"
    );
  });
});
