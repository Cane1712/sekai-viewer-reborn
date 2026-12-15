import { describe, expect, it } from "vitest";
import {
  activeCardFilterCount,
  activeEventFilterCount,
  applyEventFilter,
  cardFilterEntries,
  defaultCardFilter,
  defaultEventFilter,
  eventFilterEntries,
  parseCardFilter,
  parseEventFilter,
  parseSelectorLimit,
  SELECTOR_PAGE_SIZE,
  selectorSearch,
  toggleFilterValue
} from "#classic/story/selector-filter.js";

const params = (query: string) => new URLSearchParams(query);

describe("selector filter query", () => {
  it("reads classic's defaults from a bare URL", () => {
    expect(parseEventFilter(params(""))).toEqual(defaultEventFilter());
    expect(parseCardFilter(params(""))).toEqual(defaultCardFilter());
    expect(eventFilterEntries(defaultEventFilter())).toEqual([]);
    expect(cardFilterEntries(defaultCardFilter())).toEqual([]);
  });

  it("keeps known values only and drops duplicates", () => {
    const filter = parseEventFilter(
      params(
        "q=%20Leo%20&event_type=marathon,bogus,marathon&unit=idol,mixed&sort_by=startAt&sort_order=asc"
      )
    );
    expect(filter).toEqual({
      q: "Leo",
      eventTypes: ["marathon"],
      units: ["idol", "mixed"],
      sortBy: "startAt",
      sortOrder: "asc"
    });
    expect(activeEventFilterCount(filter)).toBe(4);
    const card = parseCardFilter(
      params("rarity=rarity_4,x&attr=cool&skill=score_up&sort_by=releaseAt")
    );
    expect(card.rarities).toEqual(["rarity_4"]);
    expect(card.sortBy).toBe("releaseAt");
    expect(card.sortOrder).toBe("asc");
    expect(activeCardFilterCount(card)).toBe(3);
    expect(card.unreleased).toBe(false);
  });

  it("reads and writes the show-unreleased-cards switch", () => {
    const card = parseCardFilter(params("unreleased=1"));
    expect(card.unreleased).toBe(true);
    expect(activeCardFilterCount(card)).toBe(1);
    expect(cardFilterEntries(card)).toEqual([["unreleased", "1"]]);
    expect(parseCardFilter(params("unreleased=yes")).unreleased).toBe(false);
  });

  it("rounds the load-more window to whole pages", () => {
    expect(parseSelectorLimit(params(""))).toBe(SELECTOR_PAGE_SIZE);
    expect(parseSelectorLimit(params("limit=abc"))).toBe(SELECTOR_PAGE_SIZE);
    expect(parseSelectorLimit(params(`limit=${SELECTOR_PAGE_SIZE + 1}`))).toBe(
      SELECTOR_PAGE_SIZE * 2
    );
    expect(parseSelectorLimit(params("limit=999999"))).toBe(1968);
  });

  it("builds a search that keeps the region and replaces filter keys", () => {
    const current = params("region=en&q=old&limit=96");
    expect(selectorSearch(current, [["unit", "idol"]])).toBe("?region=en&unit=idol");
    expect(selectorSearch(current, [], SELECTOR_PAGE_SIZE * 2)).toBe("?region=en&limit=96");
    expect(selectorSearch(params("q=x"), [])).toBe("");
  });

  it("toggles multi-select values", () => {
    expect(toggleFilterValue(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleFilterValue(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("applyEventFilter", () => {
  const events = [
    { id: 1, name: "Alpha", eventType: "marathon", unit: "idol", startAt: 300 },
    { id: 2, name: "Beta", eventType: "cheerful_carnival", unit: "none", startAt: 100 },
    { id: 3, name: "Gamma", eventType: "marathon", startAt: 200 }
  ];

  it("sorts newest id first by default", () => {
    expect(applyEventFilter(events, defaultEventFilter()).map((event) => event.id)).toEqual([
      3, 2, 1
    ]);
  });

  it("sorts by start date and filters by type, unit and search", () => {
    const base = defaultEventFilter();
    expect(
      applyEventFilter(events, { ...base, sortBy: "startAt", sortOrder: "asc" }).map((e) => e.id)
    ).toEqual([2, 3, 1]);
    expect(
      applyEventFilter(events, { ...base, eventTypes: ["marathon"] }).map((e) => e.id)
    ).toEqual([3, 1]);
    expect(applyEventFilter(events, { ...base, units: ["mixed"] }).map((e) => e.id)).toEqual([
      3, 2
    ]);
    expect(applyEventFilter(events, { ...base, q: "alp" }).map((e) => e.id)).toEqual([1]);
    expect(applyEventFilter(events, { ...base, q: "#2" }).map((e) => e.id)).toEqual([2]);
  });
});
