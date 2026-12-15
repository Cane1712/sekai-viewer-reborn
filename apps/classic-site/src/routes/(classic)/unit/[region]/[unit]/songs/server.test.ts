import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#content/lib/server/config.js", () => ({ getMasterApiBaseUrl }));
const { getMusicsByRegionList } = vi.hoisted(() => ({ getMusicsByRegionList: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getMusicsByRegionList }));

import { GET } from "./+server";

const runGet = (region: string, unit: string, search = "") =>
  GET({
    params: { region, unit },
    url: new URL(`https://classic.test/unit/${region}/${unit}/songs${search}`)
  } as unknown as Parameters<typeof GET>[0]);

describe("unit songs endpoint", () => {
  beforeEach(() => {
    getMusicsByRegionList.mockReset();
  });

  it("returns every released song of the unit's tag in ID order, page by page", async () => {
    getMusicsByRegionList
      .mockResolvedValueOnce({
        data: {
          items: [{ id: 761, title: "Song A", assetbundleName: "jacket_s_761", composer: "A" }],
          pagination: { page: 1, page_size: 100, total: 2, total_pages: 2, has_next: true }
        }
      })
      .mockResolvedValueOnce({
        data: {
          items: [{ id: 762, title: "Song B" }],
          pagination: { page: 2, page_size: 100, total: 2, total_pages: 2, has_next: false }
        }
      });

    const response = await runGet("en", "light_sound");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [
        { id: 761, title: "Song A", assetbundleName: "jacket_s_761" },
        { id: 762, title: "Song B", assetbundleName: null }
      ]
    });
    expect(getMusicsByRegionList).toHaveBeenCalledTimes(2);
    expect(getMusicsByRegionList).toHaveBeenNthCalledWith(1, {
      baseUrl: "https://master-api.test",
      path: { region: "en" },
      query: {
        page: 1,
        page_size: 100,
        tag: "light_music_club",
        spoiler: false,
        sort_by: "id",
        sort_order: "asc"
      }
    });
  });

  it("includes unreleased songs with the spoiler setting", async () => {
    getMusicsByRegionList.mockResolvedValue({ data: { items: [], pagination: {} } });

    await runGet("jp", "idol", "?spoiler=true");

    expect(getMusicsByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ tag: "idol", spoiler: true }) })
    );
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
});
