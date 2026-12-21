import { describe, expect, it, vi } from "vitest";
import type { MasterApi } from "@platform/sekai-domain";
import { COMPARE_LIST_SIZE, loadCompareEvents, toCompareEvent } from "./ranking-compare.js";

const DAY = 86_400_000;
const raw = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Event ${id}`,
  eventType: "marathon",
  unit: "light_sound",
  startAt: id * DAY,
  aggregateAt: id * DAY + 8 * DAY,
  closedAt: id * DAY + 9 * DAY,
  ...extra
});
const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 30,
  hasNext: false
});

const fakeApi = (get: (path: string, params?: Record<string, unknown>) => unknown): MasterApi =>
  ({
    get: vi.fn(async (path: string, params?: Record<string, unknown>) => get(path, params))
  }) as unknown as MasterApi;

describe("toCompareEvent", () => {
  it("needs a start and an end, taking the aggregate time as the end", () => {
    expect(toCompareEvent(null)).toBeNull();
    const row = {
      id: 1,
      name: "A",
      eventType: "marathon",
      unit: null,
      assetBundleName: null,
      startAt: 10,
      aggregateAt: 20,
      closedAt: 30,
      bannerCharacterId: null
    };
    expect(toCompareEvent(row)).toMatchObject({ id: 1, startAt: 10, endAt: 20 });
    expect(toCompareEvent({ ...row, aggregateAt: null })).toMatchObject({ endAt: 30 });
    expect(toCompareEvent({ ...row, startAt: null })).toBeNull();
  });

  it("reads the unit from an event's own record as from a list", async () => {
    const api = fakeApi(() => raw(7, { unit: { unit: "idol", unitName: "MMJ" } }));
    const [event] = await loadCompareEvents(api, "jp", { ids: [7] }, 0);
    expect(event?.unit).toBe("idol");
  });
});

describe("loadCompareEvents", () => {
  const now = 200 * DAY;

  it("answers nothing in a region without rankings", async () => {
    const api = fakeApi(() => ({}));
    expect(await loadCompareEvents(api, "cn", { ids: [1] }, now)).toEqual([]);
  });

  it("fetches the asked events in order, leaving out missing ones", async () => {
    const api = fakeApi((path) => {
      if (path === "events/jp/2") return raw(2);
      if (path === "events/jp/5") return raw(5);
      return null;
    });
    const events = await loadCompareEvents(api, "jp", { ids: [5, 9, 2] }, now);
    expect(events.map((event) => event.id)).toEqual([5, 2]);
  });

  it("searches by name and keeps only events that have begun", async () => {
    const api = fakeApi(() => ({ events: page([raw(300), raw(150), raw(120)]) }));
    const events = await loadCompareEvents(api, "jp", { q: "Event" }, now);
    expect(events.map((event) => event.id)).toEqual([150, 120]);
  });

  it("suggests the same type and unit, filled up with the same type", async () => {
    const api = fakeApi((path, params) => {
      if (path === "events/jp/100") return raw(100);
      if (params?.unit) return page([raw(100), raw(90), raw(80)]);
      return page([raw(95), raw(90), ...Array.from({ length: 10 }, (_, index) => raw(50 - index))]);
    });
    const events = await loadCompareEvents(api, "jp", { like: 100 }, now);
    expect(events[0]?.id).toBe(90);
    expect(events.map((event) => event.id)).not.toContain(100);
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length);
    expect(events).toHaveLength(COMPARE_LIST_SIZE);
  });
});
