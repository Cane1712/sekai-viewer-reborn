import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

const unitUrl = (search = ""): URL => new URL(`https://viewer.example/unit/jp/idol${search}`);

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

    const result = (await load({
      locals: {},
      params: { region: "JP", unit: " IDOL " },
      url: unitUrl()
    } as Parameters<typeof load>[0])) as {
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
    const result = (await load({
      locals: {},
      params: { region: "invalid", unit: "unknown" },
      url: unitUrl()
    } as Parameters<typeof load>[0])) as {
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

    const result = (await load({
      locals: {},
      params: { region: "jp", unit: "idol" },
      url: unitUrl()
    } as Parameters<typeof load>[0])) as {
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

    const result = (await load({
      locals: {},
      params: { region: "en", unit: "light_sound" },
      url: unitUrl()
    } as Parameters<typeof load>[0])) as { songTag: string | null; songs: Promise<unknown> };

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

    const result = (await load({
      locals: {},
      params: { region: "jp", unit: "piapro" },
      url: unitUrl()
    } as Parameters<typeof load>[0])) as { songTag: string | null; songs: Promise<unknown> };

    expect(result.songTag).toBe("vocaloid");
    await expect(result.songs).resolves.toEqual({ items: [], loadFailed: true });
  });

  it("includes unreleased songs when the page asks for spoilers", async () => {
    getUnitProfilesByRegionByUnit.mockResolvedValue({ data: { unit: "idol" } });
    getUnitProfilesByRegionByUnitMembers.mockResolvedValue({ data: { items: [] } });

    const result = (await load({
      locals: {},
      params: { region: "jp", unit: "idol" },
      url: unitUrl("?spoiler=true")
    } as Parameters<typeof load>[0])) as { songs: Promise<unknown> };
    await result.songs;

    expect(getMusicsByRegionList).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: expect.objectContaining({ spoiler: true }) })
    );
  });
});

describe("unit detail page cache", () => {
  const loadLocals = async (unit = "idol") => {
    const locals: App.Locals = documentLocals();
    await load({
      locals,
      params: { region: "jp", unit },
      url: unitUrl()
    } as unknown as Parameters<typeof load>[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getMusicsByRegionList.mockReset().mockResolvedValue({
      data: { items: [], pagination: { page: 1, page_size: 6, total: 0, total_pages: 0 } }
    });
    getUnitProfilesByRegionByUnit.mockReset().mockResolvedValue({
      data: { unit: "idol", unitName: "MORE MORE JUMP!" }
    });
    getUnitProfilesByRegionByUnitMembers.mockReset().mockResolvedValue({
      data: { items: [{ gameCharacterId: 2, firstName: "Minori", unit: "idol" }] }
    });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded unit cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    [
      "the profile answers an error, which renders as not found",
      () => getUnitProfilesByRegionByUnit.mockResolvedValue({ error: { status: 500 } })
    ],
    [
      "the members answer an error, which renders an empty roster",
      () => getUnitProfilesByRegionByUnitMembers.mockResolvedValue({ error: { status: 500 } })
    ],
    ["the songs failed", () => getMusicsByRegionList.mockRejectedValue(new Error("down"))]
  ])("keeps the page out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });

  it("keeps an unknown unit, a not-found render, out of the cache", async () => {
    expect((await loadLocals("unknown")).pageCache).toBe("skip");
  });
});
