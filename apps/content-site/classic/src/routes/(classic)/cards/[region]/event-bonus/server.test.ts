import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getEventsByRegionList: vi.fn(),
  getEventsByRegionCurrent: vi.fn(),
  getEventsByRegionByIdBonuses: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => mocks);
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master.test" }));

import { GET } from "./+server";

const request = () =>
  ({
    params: { region: "jp" },
    url: new URL("https://content.test/classic/cards/jp/event-bonus")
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
