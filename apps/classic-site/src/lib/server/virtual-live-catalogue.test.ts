import { describe, expect, it } from "vitest";
import { parseVirtualLiveListQuery } from "#classic/virtual-live-query.js";
import type { VirtualLiveListItem } from "#content/lib/domain/virtual-live.js";
import { queryVirtualLives } from "./virtual-live-catalogue";

const NOW = Date.UTC(2026, 11, 10);
const DAY = 86_400_000;
const live = (id: number, startOffset: number, endOffset: number): VirtualLiveListItem => ({
  id: String(id),
  name: `Live ${id}`,
  virtualLiveType: "normal",
  assetBundleName: null,
  groupAssetBundleName: null,
  startAt: NOW + startOffset * DAY,
  endAt: NOW + endOffset * DAY,
  status: "ended"
});

const all = [live(1, -10, -9), live(2, -1, 5), live(3, 3, 4), live(4, -5, -4)];
const ids = (search: string) =>
  queryVirtualLives(
    all,
    parseVirtualLiveListQuery(new URLSearchParams(search)),
    1,
    12,
    NOW
  ).items.map((item) => item.id);

describe("virtual live list query", () => {
  it("sorts by start time, newest first, and hides unreleased lives", () => {
    expect(ids("ongoing_first=false")).toEqual(["2", "4", "1"]);
    expect(ids("spoiler=1&ongoing_first=0")).toEqual(["3", "2", "4", "1"]);
    expect(ids("spoiler=true&ongoing_first=false")).toEqual(["3", "2", "4", "1"]);
  });

  it("sorts by ID and puts ongoing lives first when asked", () => {
    expect(ids("sort_by=id&sort_order=asc&ongoing_first=false")).toEqual(["1", "2", "4"]);
    expect(ids("sort_by=id&sort_order=asc&ongoing_first=1")[0]).toBe("2");
    expect(ids("sort_by=id&sort_order=asc&ongoing_first=true")[0]).toBe("2");
  });

  it("puts ongoing lives first when the URL leaves the flag out, as the event and gacha lists do", () => {
    expect(ids("sort_by=id&sort_order=asc")).toEqual(["2", "1", "4"]);
    expect(ids("spoiler=true")).toEqual(["2", "3", "4", "1"]);
  });

  it("keeps lives that start together in ascending ID order in both directions", () => {
    const tied = [live(10, -5, -4), live(2, -5, -4), live(7, -30, -29)];
    const order = (search: string) =>
      queryVirtualLives(
        tied,
        parseVirtualLiveListQuery(new URLSearchParams(search)),
        1,
        12,
        NOW
      ).items.map((item) => item.id);
    expect(order("")).toEqual(["2", "10", "7"]);
    expect(order("sort_order=asc")).toEqual(["7", "2", "10"]);
  });

  it("searches names and pages the result", () => {
    expect(ids("name=live%204")).toEqual(["4"]);
    const page = queryVirtualLives(
      all,
      parseVirtualLiveListQuery(new URLSearchParams("")),
      2,
      2,
      NOW
    );
    expect(page.items.map((item) => item.id)).toEqual(["1"]);
    expect(page.pagination).toEqual({ page: 2, pageSize: 2, total: 3, hasNext: false });
  });

  it("filters by Reborn's exact ID and live types", () => {
    expect(ids("id=4")).toEqual(["4"]);
    expect(ids("id=abc")).toEqual(["2", "4", "1"]);
    const typed = [...all.slice(0, 3), { ...all[3]!, virtualLiveType: "beginner" }];
    const query = parseVirtualLiveListQuery(
      new URLSearchParams("virtual_live_type=beginner&virtual_live_type=bogus")
    );
    expect(query.types).toEqual(["beginner"]);
    expect(queryVirtualLives(typed, query, 1, 12, NOW).items.map((item) => item.id)).toEqual(["4"]);
  });
});
