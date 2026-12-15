import { describe, expect, it } from "vitest";
import {
  DEFAULT_EVENT_LIST_QUERY,
  countEventListFilters,
  dateRangeBounds,
  isEventOngoing,
  parseDateBound,
  parseEventListQuery,
  pickIds,
  pickMany,
  toEventListSearchParams
} from "./event-list-query";

describe("event list date bounds", () => {
  it("accepts an existing YYYY-MM-DD date, trimmed", () => {
    expect(parseDateBound(" 2024-02-29 ")).toBe("2024-02-29");
  });

  it("rejects text that is not a date or a day that does not exist", () => {
    expect(parseDateBound(null)).toBeNull();
    expect(parseDateBound("2024/02/01")).toBeNull();
    expect(parseDateBound("2024-2-1")).toBeNull();
    expect(parseDateBound("20a4-02-01")).toBeNull();
    expect(parseDateBound("2024-0b-01")).toBeNull();
    expect(parseDateBound("2024-02-0c")).toBeNull();
    expect(parseDateBound("2023-02-29")).toBeNull();
    expect(parseDateBound("2024-13-01")).toBeNull();
  });

  it("spans whole UTC days and leaves a missing end open", () => {
    expect(dateRangeBounds("2024-01-01", "2024-01-01")).toEqual({
      from: Date.UTC(2024, 0, 1),
      to: Date.UTC(2024, 0, 2) - 1
    });
    expect(dateRangeBounds(null, null)).toEqual({ from: null, to: null });
  });
});

describe("event list parameter lists", () => {
  it("reads known values from repeated and comma separated parameters once each", () => {
    const params = new URLSearchParams("unit=idol,street&unit= idol&unit=nope");
    expect(pickMany(params, "unit", ["idol", "street"])).toEqual(["idol", "street"]);
  });

  it("reads positive integer ids and skips other text", () => {
    const params = new URLSearchParams("id=3,0,x,,3&id=12&id=-4&id=99999999999999999");
    expect(pickIds(params, "id")).toEqual([3, 12]);
  });
});

describe("event list query", () => {
  it("reads the sort order and falls back to the default for other values", () => {
    expect(parseEventListQuery(new URLSearchParams("sort_order=asc")).sortOrder).toBe("asc");
    expect(parseEventListQuery(new URLSearchParams("sort_order=desc")).sortOrder).toBe("desc");
    expect(parseEventListQuery(new URLSearchParams("sort_order=up")).sortOrder).toBe(
      DEFAULT_EVENT_LIST_QUERY.sortOrder
    );
  });

  it("writes every non-default filter and the end date, and round-trips them", () => {
    const query = {
      ...DEFAULT_EVENT_LIST_QUERY,
      startTo: "2024-03-31",
      eventMusic: "excl" as const,
      bonusAttrs: ["cute"]
    };
    const params = toEventListSearchParams(query, 1);
    expect(params.toString()).toBe("start_to=2024-03-31&event_music=excl&bonus_attr=cute");
    expect(parseEventListQuery(params)).toEqual(query);
  });

  it("counts the filters that are set, a date range as one", () => {
    expect(countEventListFilters(DEFAULT_EVENT_LIST_QUERY)).toBe(0);
    expect(
      countEventListFilters({
        ...DEFAULT_EVENT_LIST_QUERY,
        name: "a",
        eventTypes: ["marathon"],
        startFrom: "2024-01-01",
        startTo: "2024-02-01",
        unitType: "event",
        units: ["idol"],
        keyStory: "incl",
        eventMusic: "excl",
        bonusAttrs: ["cool"],
        bonusCharacters: [1],
        supportUnits: ["idol"],
        spoiler: true,
        ongoingFirst: false
      })
    ).toBe(10);
    expect(countEventListFilters({ ...DEFAULT_EVENT_LIST_QUERY, startTo: "2024-01-01" })).toBe(1);
  });
});

describe("ongoing events", () => {
  const now = 1_000;

  it("runs from its start until its aggregation", () => {
    expect(isEventOngoing({ startAt: 1_000, aggregateAt: 2_000 }, now)).toBe(true);
    expect(isEventOngoing({ startAt: 500, aggregateAt: 1_000 }, now)).toBe(false);
    expect(isEventOngoing({ startAt: 1_001, aggregateAt: 2_000 }, now)).toBe(false);
  });

  it("does not run without a start or an aggregation time", () => {
    expect(isEventOngoing({ startAt: null, aggregateAt: 2_000 }, now)).toBe(false);
    expect(isEventOngoing({ startAt: 500, aggregateAt: null }, now)).toBe(false);
  });
});
