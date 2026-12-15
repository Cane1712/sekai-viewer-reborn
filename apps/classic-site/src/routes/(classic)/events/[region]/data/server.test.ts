import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchEventListPage: vi.fn(),
  getMasterApiBaseUrl: vi.fn(() => "https://master.example.test")
}));

vi.mock("#classic/server/event-catalogue.js", () => ({
  fetchEventListPage: mocks.fetchEventListPage
}));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: mocks.getMasterApiBaseUrl
}));

import { GET } from "./+server";

const request = (search = "") =>
  ({
    params: { region: "en" },
    url: new URL(`https://content.example.test/classic/events/en/data${search}`)
  }) as never;

describe("classic event list data route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the page the server filtered and sorted from the URL query", async () => {
    const page = {
      items: [{ id: 42, name: "Wonder event" }],
      pagination: { page: 2, pageSize: 24, total: 25, hasNext: false }
    };
    mocks.fetchEventListPage.mockResolvedValueOnce(page);

    const response = await GET(
      request("?page=2&sort_by=name&sort_order=asc&event_type=marathon&bonus_attr=cool")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(page);
    const [baseUrl, region, query, pageNumber] = mocks.fetchEventListPage.mock.calls[0];
    expect([baseUrl, region, pageNumber]).toEqual(["https://master.example.test", "en", 2]);
    expect(query).toMatchObject({
      sortBy: "name",
      sortOrder: "asc",
      eventTypes: ["marathon"],
      bonusAttrs: ["cool"],
      spoiler: false,
      ongoingFirst: true
    });
  });

  it("answers 500 when the list cannot be loaded", async () => {
    mocks.fetchEventListPage.mockRejectedValueOnce(new Error("down"));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: true });
  });
});
