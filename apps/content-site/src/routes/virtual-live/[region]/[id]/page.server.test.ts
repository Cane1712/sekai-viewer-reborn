import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getMusicsByRegionById,
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability,
  getVirtualLivesByRegionById,
  getVirtualLivesByRegionByIdSchedules,
  getVirtualLivesByRegionByIdSetlists,
  getVirtualLivesRegionsByIdAvailability
} = vi.hoisted(() => ({
  getMusicsByRegionById: vi.fn(),
  getMusicsByRegionByIdDetail: vi.fn(),
  getMusicsRegionsByIdAvailability: vi.fn(),
  getVirtualLivesByRegionById: vi.fn(),
  getVirtualLivesByRegionByIdSchedules: vi.fn(),
  getVirtualLivesByRegionByIdSetlists: vi.fn(),
  getVirtualLivesRegionsByIdAvailability: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getMusicsByRegionById,
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability,
  getVirtualLivesByRegionById,
  getVirtualLivesByRegionByIdSchedules,
  getVirtualLivesByRegionByIdSetlists,
  getVirtualLivesRegionsByIdAvailability
}));

const { getMusicAssetServer } = vi.hoisted(() => ({ getMusicAssetServer: vi.fn() }));
vi.mock("#lib/assets/index.js", () => ({ getMusicAssetServer }));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

const { aggregateGameCharacterUnitsByRegion } = vi.hoisted(() => ({
  aggregateGameCharacterUnitsByRegion: vi.fn()
}));
vi.mock("#lib/server/character-pages.js", () => ({ aggregateGameCharacterUnitsByRegion }));

const {
  buildCharacterUnitEnrichmentMap,
  enrichVirtualLiveCharacters,
  parseVirtualLiveDetail,
  parseVirtualLiveSetlistItems
} = vi.hoisted(() => ({
  buildCharacterUnitEnrichmentMap: vi.fn(),
  enrichVirtualLiveCharacters: vi.fn(),
  parseVirtualLiveDetail: vi.fn(),
  parseVirtualLiveSetlistItems: vi.fn()
}));
vi.mock("#lib/server/virtual-live-detail.js", () => ({
  buildCharacterUnitEnrichmentMap,
  enrichVirtualLiveCharacters,
  parseVirtualLiveDetail,
  parseVirtualLiveSetlistItems
}));

const { parseMusicDetail } = vi.hoisted(() => ({ parseMusicDetail: vi.fn() }));
vi.mock("#lib/server/music-detail.js", () => ({ parseMusicDetail }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

type VirtualLivePageLoadResult = {
  region: string;
  virtualLivePayload: Promise<{
    virtualLive: null;
    debugVirtualLiveJson: null;
    error: string | null;
  }>;
};

// The load is synchronous; a settled promise lets every case await it the same way.
const runLoad = (region: string, id: string, search = "") =>
  Promise.resolve().then(() =>
    load({
      locals: {},
      params: { region, id },
      url: new URL(`https://viewer.example/virtual-live/${region}/${id}${search}`),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])
  );

describe("virtual live detail page load", () => {
  beforeEach(() => {
    getMusicsByRegionById.mockReset();
    getMusicsByRegionByIdDetail.mockReset();
    getMusicsRegionsByIdAvailability.mockReset();
    getVirtualLivesByRegionById.mockReset();
    getVirtualLivesByRegionByIdSchedules.mockReset();
    getVirtualLivesByRegionByIdSetlists.mockReset();
    getVirtualLivesRegionsByIdAvailability.mockReset();
    getVirtualLivesByRegionByIdSchedules.mockResolvedValue({ data: { items: [] } });
    getVirtualLivesByRegionByIdSetlists.mockResolvedValue({ data: { items: [] } });
    getVirtualLivesRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    getMasterApiBaseUrl.mockReset();
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    aggregateGameCharacterUnitsByRegion.mockReset();
    aggregateGameCharacterUnitsByRegion.mockResolvedValue({
      data: { items: [] },
      loadFailed: false
    });
    getMusicAssetServer.mockReset();
    getMusicAssetServer.mockReturnValue("jp");
    buildCharacterUnitEnrichmentMap.mockReset();
    enrichVirtualLiveCharacters.mockReset();
    parseVirtualLiveDetail.mockReset();
    parseVirtualLiveSetlistItems.mockReset();
    parseMusicDetail.mockReset();
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      await expect(runLoad("jp", id)).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getVirtualLivesByRegionById).not.toHaveBeenCalled();
      expect(getVirtualLivesRegionsByIdAvailability).not.toHaveBeenCalled();
    }
  );

  it("normalizes an unknown region", async () => {
    getVirtualLivesByRegionById.mockResolvedValue({ data: {} });

    const result = (await runLoad("invalid", "1")) as VirtualLivePageLoadResult;

    expect(result.region).toBe("jp");
  });

  it.each(["error response", "request rejection"] as const)(
    "returns the failed-load message key after a detail API %s",
    async (failureMode) => {
      if (failureMode === "error response") {
        getVirtualLivesByRegionById.mockResolvedValue({ error: new Error("upstream failure") });
      } else {
        getVirtualLivesByRegionById.mockRejectedValue(new Error("network failure"));
      }

      const result = (await runLoad("invalid", "1")) as VirtualLivePageLoadResult;

      expect(result.region).toBe("jp");
      await expect(result.virtualLivePayload).resolves.toEqual({
        virtualLive: null,
        debugVirtualLiveJson: null,
        error: "failedToLoadVirtualLiveData"
      });
      expect(getVirtualLivesByRegionById).toHaveBeenCalledWith({
        baseUrl: "https://master-api.test",
        path: { region: "jp", id: "1" }
      });
    }
  );
  const loadScreenMvAssetRegion = async (
    setlistMusicId: number,
    screenMvAvailability: () => Promise<unknown>,
    search = ""
  ) => {
    getVirtualLivesByRegionById.mockResolvedValue({ data: {} });
    parseVirtualLiveDetail.mockReturnValue({
      schedules: [{}],
      setlists: [{ virtualLiveSetlistType: "music", musicId: setlistMusicId, musicVocalId: null }],
      screenMvMusicVocal: { musicId: 5, musicVocalType: null, caption: null, characterIds: [] }
    });
    enrichVirtualLiveCharacters.mockImplementation((detail) => detail);
    getMusicsByRegionByIdDetail.mockResolvedValue({ data: {} });
    getMusicsRegionsByIdAvailability.mockImplementation(({ path }: { path: { id: string } }) =>
      path.id === "5" && setlistMusicId !== 5
        ? screenMvAvailability()
        : Promise.resolve({ data: ["jp", "en"] })
    );
    getMusicAssetServer.mockImplementation((region: string, availableRegions: string[]) =>
      availableRegions.includes("jp") ? "jp" : region
    );
    parseMusicDetail.mockReturnValue({
      id: String(setlistMusicId),
      title: "Setlist song",
      assetBundleName: "jacket_s_set",
      fillerSec: null,
      creatorArtist: null,
      vocals: []
    });
    getMusicsByRegionById.mockResolvedValue({
      data: { title: "Screen song", assetbundleName: "jacket_s_005" }
    });

    const result = (await runLoad("en", "1", search)) as unknown as {
      virtualLivePayload: Promise<{
        virtualLive: { screenMvMusicVocal: { musicAssetRegion: string | null } } | null;
      }>;
    };
    return (await result.virtualLivePayload).virtualLive?.screenMvMusicVocal.musicAssetRegion;
  };

  it("takes the screen MV jacket region from a setlist that holds the song", async () => {
    await expect(loadScreenMvAssetRegion(5, vi.fn())).resolves.toBe("jp");
    // The jacket region adds no request: only the setlist song's availability is loaded.
    expect(getMusicsRegionsByIdAvailability).toHaveBeenCalledExactlyOnceWith({
      baseUrl: "https://master-api.test",
      path: { id: "5" }
    });
  });

  it.each([
    ["only the Japanese server holds the song", () => Promise.resolve({ data: ["jp"] }), "jp"],
    ["the current server holds the song", () => Promise.resolve({ data: ["en"] }), "en"],
    ["the lookup answers with an error", () => Promise.resolve({ error: new Error("x") }), "en"],
    ["the lookup rejects", () => Promise.reject(new Error("network failure")), "en"]
  ] as const)(
    "looks up the screen MV jacket region itself when %s",
    async (_, screenMvAvailability, musicAssetRegion) => {
      await expect(loadScreenMvAssetRegion(6, screenMvAvailability)).resolves.toBe(
        musicAssetRegion
      );
      expect(getMusicsRegionsByIdAvailability).toHaveBeenCalledWith({
        baseUrl: "https://master-api.test",
        path: { id: "5" }
      });
    }
  );

  it.each([
    ["", false],
    ["?spoiler=true", true]
  ] as const)(
    "passes the page's spoiler query %j on to the setlist song detail",
    async (search, spoiler) => {
      await loadScreenMvAssetRegion(5, vi.fn(), search);
      expect(getMusicsByRegionByIdDetail).toHaveBeenCalledExactlyOnceWith({
        baseUrl: "https://master-api.test",
        path: { region: "en", id: "5" },
        query: { spoiler }
      });
    }
  );

  it("does not report an error when the detail API succeeds", async () => {
    getVirtualLivesByRegionById.mockResolvedValue({ data: {} });

    const result = (await runLoad("jp", "1")) as VirtualLivePageLoadResult;

    await expect(result.virtualLivePayload).resolves.toEqual({
      virtualLive: null,
      debugVirtualLiveJson: null,
      error: null
    });
  });
});

describe("virtual live detail page cache", () => {
  const loadLocals = async () => {
    const locals: App.Locals = documentLocals();
    await load({
      locals,
      params: { region: "jp", id: "1" },
      url: new URL("https://viewer.example/virtual-live/jp/1")
    } as unknown as Parameters<typeof load>[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getVirtualLivesByRegionById.mockReset().mockResolvedValue({ data: {} });
    getVirtualLivesByRegionByIdSchedules.mockReset().mockResolvedValue({ data: { items: [] } });
    getVirtualLivesByRegionByIdSetlists.mockReset().mockResolvedValue({ data: { items: [] } });
    getVirtualLivesRegionsByIdAvailability.mockReset().mockResolvedValue({ data: ["jp"] });
    aggregateGameCharacterUnitsByRegion
      .mockReset()
      .mockResolvedValue({ data: { items: [] }, loadFailed: false });
    parseVirtualLiveDetail.mockReset().mockReturnValue({
      schedules: [{}],
      setlists: [{ virtualLiveSetlistType: "music", musicId: 3, musicVocalId: null }],
      screenMvMusicVocal: { musicId: 5, musicVocalType: null, caption: null, characterIds: [] }
    });
    enrichVirtualLiveCharacters.mockReset().mockImplementation((detail) => detail);
    getMusicsByRegionByIdDetail.mockReset().mockResolvedValue({ data: {} });
    getMusicsRegionsByIdAvailability.mockReset().mockResolvedValue({ data: ["jp"] });
    getMusicAssetServer.mockReset().mockReturnValue("jp");
    parseMusicDetail.mockReset().mockReturnValue({
      id: "3",
      title: "Setlist song",
      assetBundleName: "jacket_s_003",
      fillerSec: null,
      creatorArtist: null,
      vocals: []
    });
    getMusicsByRegionById.mockReset().mockResolvedValue({
      data: { title: "Screen song", assetbundleName: "jacket_s_005" }
    });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded show cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it("leaves a show whose setlist names a song this region lacks (404) cacheable", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({ error: {}, response: { status: 404 } });
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    ["the show is not found", () => parseVirtualLiveDetail.mockReturnValue(null)],
    [
      "the show failed",
      () => getVirtualLivesByRegionById.mockResolvedValue({ error: { status: 500 } })
    ],
    [
      "the character units failed",
      () => aggregateGameCharacterUnitsByRegion.mockResolvedValue({ loadFailed: true, data: null })
    ],
    [
      "the schedules failed and the detail has none",
      () => {
        parseVirtualLiveDetail.mockReturnValue({ schedules: [], setlists: [] });
        getVirtualLivesByRegionByIdSchedules.mockResolvedValue({ error: { status: 500 } });
      }
    ],
    [
      "the setlist failed and the detail has none",
      () => {
        parseVirtualLiveDetail.mockReturnValue({ schedules: [{}], setlists: [] });
        getVirtualLivesByRegionByIdSetlists.mockResolvedValue({ error: { status: 500 } });
      }
    ],
    [
      "a setlist song failed",
      () => getMusicsByRegionByIdDetail.mockResolvedValue({ error: {}, response: { status: 500 } })
    ],
    [
      "a setlist song rejected",
      () => getMusicsByRegionByIdDetail.mockRejectedValue(new Error("x"))
    ],
    [
      "a song's availability failed",
      () => getMusicsRegionsByIdAvailability.mockResolvedValue({ error: { status: 503 } })
    ],
    [
      "the screen MV song failed",
      () => getMusicsByRegionById.mockResolvedValue({ error: {}, response: { status: 500 } })
    ],
    ["the screen MV song rejected", () => getMusicsByRegionById.mockRejectedValue(new Error("x"))]
  ])("keeps the page out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });
});
