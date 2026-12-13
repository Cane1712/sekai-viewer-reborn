import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));
const { getMusicsByRegionList } = vi.hoisted(() => ({ getMusicsByRegionList: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getMusicsByRegionList }));

import { GET } from "./+server";

const runGet = (region: string, unit: string, search = "") =>
  GET({
    params: { region, unit },
    url: new URL(`https://viewer.example/unit/${region}/${unit}/songs${search}`)
  } as unknown as Parameters<typeof GET>[0]);

describe("unit songs endpoint", () => {
  beforeEach(() => {
    getMusicsByRegionList.mockReset();
  });

  it("returns the unit's newest released songs in one bounded request", async () => {
    getMusicsByRegionList.mockResolvedValue({
      data: {
        items: [{ id: 761, title: "Song A", assetbundleName: "jacket_s_761", composer: "A" }],
        pagination: { page: 1, page_size: 6, total: 1, total_pages: 1, has_next: false }
      }
    });

    const response = await runGet("en", "light_sound");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      items: [{ id: "761", title: "Song A", assetBundleName: "jacket_s_761", composer: "A" }]
    });
    expect(getMusicsByRegionList).toHaveBeenCalledOnce();
    expect(getMusicsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "en" },
      query: expect.objectContaining({
        page: 1,
        page_size: 6,
        spoiler: false,
        tag: "light_music_club",
        sort_by: "publishedAt",
        sort_order: "desc"
      })
    });
  });

  it("returns not found for a unit without songs, without a request", async () => {
    const response = await runGet("jp", "unknown");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: true });
    expect(getMusicsByRegionList).not.toHaveBeenCalled();
  });

  it("returns a server error when the songs cannot be loaded", async () => {
    getMusicsByRegionList.mockResolvedValue({ error: { message: "unavailable" } });

    const response = await runGet("jp", "piapro");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: true });
  });

  it("includes unreleased songs when the request asks for spoilers", async () => {
    getMusicsByRegionList.mockResolvedValue({ data: { items: [] } });

    const response = await runGet("en", "light_sound", "?spoiler=true");

    expect(response.status).toBe(200);
    expect(getMusicsByRegionList).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: expect.objectContaining({ spoiler: true }) })
    );
  });
});
