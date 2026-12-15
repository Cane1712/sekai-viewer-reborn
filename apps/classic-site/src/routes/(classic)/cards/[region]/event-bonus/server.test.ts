import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getEventsByRegionList: vi.fn(),
  getEventsByRegionCurrent: vi.fn(),
  getEventsByRegionByIdBonuses: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => mocks);
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test"
}));

import { GET } from "./+server";

const request = (query = "") =>
  ({
    params: { region: "jp" },
    url: new URL(`https://content.test/classic/cards/jp/event-bonus${query}`)
  }) as never;

const eventPage = (page: number, totalPages: number) => ({
  data: { items: [{ id: page, name: `Event ${page}` }], pagination: { total_pages: totalPages } }
});

describe("classic card list event bonus route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getEventsByRegionCurrent.mockResolvedValue({ data: { id: 2 } });
  });

  it("lists every page of events and caches the complete answer", async () => {
    mocks.getEventsByRegionList.mockImplementation(async ({ query }: { query: { page: number } }) =>
      eventPage(query.page, 2)
    );
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await response.json()).toEqual({
      events: [
        { id: 1, name: "Event 1" },
        { id: 2, name: "Event 2" }
      ],
      currentId: 2
    });
  });

  it("fails instead of caching a list with a failed page", async () => {
    mocks.getEventsByRegionList.mockImplementation(
      async ({ query }: { query: { page: number } }) =>
        query.page === 3 ? { error: { message: "down" } } : eventPage(query.page, 4)
    );
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).not.toContain("public");
  });

  it("refuses an implausible page count without fanning out", async () => {
    mocks.getEventsByRegionList.mockResolvedValue(eventPage(1, 10_000));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(mocks.getEventsByRegionList).toHaveBeenCalledTimes(1);
  });

  it("does not cache the list when the current event could not be read", async () => {
    mocks.getEventsByRegionList.mockResolvedValue(eventPage(1, 1));
    mocks.getEventsByRegionCurrent.mockResolvedValue({
      error: { message: "down" },
      response: { status: 503 }
    });
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("caches the list between events", async () => {
    mocks.getEventsByRegionList.mockResolvedValue(eventPage(1, 1));
    mocks.getEventsByRegionCurrent.mockResolvedValue({
      error: { error: { code: "EVENT_NOT_FOUND" } },
      response: { status: 404 }
    });
    const response = await GET(request());
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await response.json()).toMatchObject({ currentId: null });
  });
});

describe("classic card list event bonus route, event list rows", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("names an unnamed event by its id and skips rows without an id", async () => {
    mocks.getEventsByRegionList.mockResolvedValue({
      data: { items: [{ id: 7 }, { name: "No id" }, "row", { id: 6, name: "" }], pagination: {} }
    });
    mocks.getEventsByRegionCurrent.mockResolvedValue({ data: { id: "7" } });
    const response = await GET(request());
    expect(await response.json()).toEqual({
      events: [
        { id: 7, name: "#7" },
        { id: 6, name: "#6" }
      ],
      currentId: null
    });
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });

  it("does not cache the list when the current event request throws", async () => {
    mocks.getEventsByRegionList.mockResolvedValue({ data: { items: "none" } });
    mocks.getEventsByRegionCurrent.mockRejectedValue(new Error("down"));
    const response = await GET(request());
    expect(await response.json()).toEqual({ events: [], currentId: null });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("does not take another 404 for the time between events", async () => {
    mocks.getEventsByRegionList.mockResolvedValue(eventPage(1, 1));
    mocks.getEventsByRegionCurrent.mockResolvedValue({
      error: { error: { code: "REGION_NOT_FOUND" } },
      response: { status: 404 }
    });
    const response = await GET(request());
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("fails when the first page has no data", async () => {
    mocks.getEventsByRegionList.mockResolvedValue({});
    mocks.getEventsByRegionCurrent.mockResolvedValue({ data: { id: 1 } });
    expect((await GET(request())).status).toBe(500);
  });
});

describe("classic card list event bonus route, one event", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("answers the attribute, characters and Virtual Singer units of the 50% bonuses", async () => {
    mocks.getEventsByRegionByIdBonuses.mockResolvedValue({
      data: {
        eventDeckBonuses: [
          { bonusRate: 25, cardAttr: "cool", gameCharacterId: null },
          { bonusRate: 50, cardAttr: "cool", gameCharacterId: 1, unit: "light_sound" },
          { bonusRate: 50, cardAttr: "cool", gameCharacterId: 1, unit: "light_sound" },
          { bonusRate: 50, cardAttr: "cool", gameCharacterId: 21, unit: "light_sound" },
          { bonusRate: 50, cardAttr: "cool", gameCharacterId: 22, unit: "piapro" },
          { bonusRate: 50, cardAttr: "cool", gameCharacterId: 23 },
          { bonusRate: 50, cardAttr: "cool" },
          { bonusRate: 50, gameCharacterId: 2 },
          null
        ]
      }
    });
    const response = await GET(request("?event=12"));
    expect(mocks.getEventsByRegionByIdBonuses).toHaveBeenCalledWith({
      baseUrl: "https://master.test",
      path: { region: "jp", id: "12" }
    });
    expect(await response.json()).toEqual({
      attr: "cool",
      characterIds: [1, 21, 22, 23],
      supportUnits: ["light_sound", "piapro"]
    });
  });

  it("answers no attribute for an event without 50% bonuses", async () => {
    mocks.getEventsByRegionByIdBonuses.mockResolvedValue({ data: {} });
    const response = await GET(request("?event=3"));
    expect(await response.json()).toEqual({ attr: null, characterIds: [], supportUnits: [] });
  });

  it("fails without caching when the bonuses cannot be read", async () => {
    mocks.getEventsByRegionByIdBonuses.mockResolvedValue({ error: { message: "down" } });
    const response = await GET(request("?event=3"));
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: true });
  });
});
