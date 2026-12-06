import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));
const {
  getMusicsByRegionList,
  getUnitProfilesByRegionByUnit,
  getUnitProfilesByRegionByUnitMembers
} = vi.hoisted(() => ({
  getMusicsByRegionList: vi.fn(),
  getUnitProfilesByRegionByUnit: vi.fn(),
  getUnitProfilesByRegionByUnitMembers: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getMusicsByRegionList,
  getUnitProfilesByRegionByUnit,
  getUnitProfilesByRegionByUnitMembers
}));

import { load } from "./+page.server";

describe("unit detail page load", () => {
  beforeEach(() => {
    getMasterApiBaseUrl.mockClear();
    getMusicsByRegionList.mockReset();
    getMusicsByRegionList.mockResolvedValue({
      data: { items: [], pagination: { page: 1, page_size: 6, total: 0, total_pages: 0 } }
    });
  });

  it("parses the profile and roster from the normalized route", async () => {
    getUnitProfilesByRegionByUnit.mockResolvedValue({
      data: {
        unit: "idol",
        unitName: "MORE MORE JUMP!",
        unitProfileName: "The hopeful idols",
        profileSentence: "Delivering hope.",
        colorCode: "#88cc22"
      }
    });
    getUnitProfilesByRegionByUnitMembers.mockResolvedValue({
      data: { items: [{ gameCharacterId: 2, firstName: "Minori", unit: "idol" }] }
    });

    const result = (await load({ params: { region: "JP", unit: " IDOL " } } as Parameters<
      typeof load
    >[0])) as {
      region: string;
      unit: string | null;
      payload: Promise<unknown>;
    };
    expect(result.region).toBe("jp");
    expect(result.unit).toBe("idol");
    await expect(result.payload).resolves.toMatchObject({
      unit: { unitName: "MORE MORE JUMP!", profileName: "The hopeful idols" },
      members: [{ gameCharacterId: 2, firstName: "Minori" }],
      loadFailed: false
    });
    expect(getUnitProfilesByRegionByUnit).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "jp", unit: "idol" }
    });
  });

  it("normalizes route input and returns an unavailable state for an invalid unit", async () => {
    const result = (await load({ params: { region: "invalid", unit: "unknown" } } as Parameters<
      typeof load
    >[0])) as {
      region: string;
      unit: string | null;
      payload: Promise<unknown>;
    };
    expect(result.region).toBe("jp");
    expect(result.unit).toBeNull();
    await expect(result.payload).resolves.toEqual({ unit: null, members: [], loadFailed: false });
    const unavailable = result as unknown as { songTag: string | null; songs: Promise<unknown> };
    expect(unavailable.songTag).toBeNull();
    await expect(unavailable.songs).resolves.toEqual({ items: [], loadFailed: false });
    expect(getMusicsByRegionList).not.toHaveBeenCalled();
    expect(getMasterApiBaseUrl).toHaveBeenCalledOnce();
  });

  it("reports a load failure when the profile request rejects", async () => {
    getUnitProfilesByRegionByUnit.mockRejectedValueOnce(new Error("master api unavailable"));

    const result = (await load({ params: { region: "jp", unit: "idol" } } as Parameters<
      typeof load
    >[0])) as {
      payload: Promise<{ loadFailed: boolean }>;
    };
    await expect(result.payload).resolves.toEqual({
      unit: null,
      members: [],
      loadFailed: true
    });
  });

  it("previews the unit's newest released songs through the song list's tag filter", async () => {
    getMusicsByRegionList.mockResolvedValueOnce({
      data: {
        items: [
          { id: 761, title: "Song A", assetbundleName: "jacket_s_761", composer: "Composer A" },
          { id: 760, title: "Song B", assetbundleName: "jacket_s_760", composer: null }
        ],
        pagination: { page: 1, page_size: 6, total: 2, total_pages: 1, has_next: false }
      }
    });

    const result = (await load({ params: { region: "en", unit: "light_sound" } } as Parameters<
      typeof load
    >[0])) as { songTag: string | null; songs: Promise<unknown> };

    expect(result.songTag).toBe("light_music_club");
    await expect(result.songs).resolves.toMatchObject({
      loadFailed: false,
      items: [
        { id: "761", title: "Song A", assetBundleName: "jacket_s_761", composer: "Composer A" },
        { id: "760", title: "Song B", composer: null }
      ]
    });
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

  it("reports a song failure without failing the profile", async () => {
    getMusicsByRegionList.mockResolvedValueOnce({ error: { message: "unavailable" } });

    const result = (await load({ params: { region: "jp", unit: "piapro" } } as Parameters<
      typeof load
    >[0])) as { songTag: string | null; songs: Promise<unknown> };

    expect(result.songTag).toBe("vocaloid");
    await expect(result.songs).resolves.toEqual({ items: [], loadFailed: true });
  });
});
