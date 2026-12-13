import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getGameCharactersByRegionList,
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability
} = vi.hoisted(() => ({
  getGameCharactersByRegionList: vi.fn(),
  getMusicsByRegionByIdDetail: vi.fn(),
  getMusicsRegionsByIdAvailability: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getGameCharactersByRegionList,
  getMusicsByRegionByIdDetail,
  getMusicsRegionsByIdAvailability
}));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

const { fetchUnitProfiles, toUnitProfileMap } = vi.hoisted(() => ({
  fetchUnitProfiles: vi.fn(),
  toUnitProfileMap: vi.fn()
}));
vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles, toUnitProfileMap }));

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

describe("music detail page load", () => {
  beforeEach(() => {
    getGameCharactersByRegionList.mockReset();
    getMusicsByRegionByIdDetail.mockReset();
    getMusicsRegionsByIdAvailability.mockReset();
    getMusicsRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    getMasterApiBaseUrl.mockReset();
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockReset();
    fetchUnitProfiles.mockResolvedValue([]);
    toUnitProfileMap.mockReset();
    toUnitProfileMap.mockReturnValue({});
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      await expect(
        load({
          locals: {},
          params: { region: "jp", id },
          cookies: { get: () => undefined },
          fetch: vi.fn()
        } as unknown as Parameters<typeof load>[0])
      ).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getMusicsByRegionByIdDetail).not.toHaveBeenCalled();
      expect(getMusicsRegionsByIdAvailability).not.toHaveBeenCalled();
      expect(fetchUnitProfiles).not.toHaveBeenCalled();
    }
  );

  it("returns null seo for browsers to keep the streaming path", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const pageUrl = new URL("https://viewer.example/music/jp/1");
    const result = (await load({
      locals: {},
      params: { region: "jp", id: "1" },
      url: pageUrl,
      request: new Request(pageUrl),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as { seo: null };

    expect(result.seo).toBe(null);
  });

  it.each([
    [{ data: { regions: ["en", "tw", "kr"], regionLimited: true } }, true, ["en", "tw", "kr"]],
    [{ data: { regions: ["en", "jp"], regionLimited: false } }, false, ["en", "jp"]],
    [{ data: { regions: ["en"], regionLimited: null } }, null, ["en"]],
    [{ data: ["en"] }, null, ["en"]],
    [{ error: { error: { code: "INTERNAL" } } }, null, ["en"]]
  ])(
    "resolves the regions and regionLimited from one availability response %j",
    async (availability, regionLimited, availableRegions) => {
      getMusicsByRegionByIdDetail.mockResolvedValue({ data: { music: { id: "371", title: "S" } } });
      getMusicsRegionsByIdAvailability.mockResolvedValue(availability);

      const pageUrl = new URL("https://viewer.example/music/en/371");
      const result = (await load({
        locals: {},
        params: { region: "en", id: "371" },
        url: pageUrl,
        request: new Request(pageUrl),
        cookies: { get: () => undefined },
        fetch: vi.fn()
      } as unknown as Parameters<typeof load>[0])) as {
        availability: Promise<{ regions: string[]; regionLimited: boolean | null }>;
      };

      await expect(result.availability).resolves.toEqual({
        regions: availableRegions,
        regionLimited
      });
      expect(getMusicsRegionsByIdAvailability).toHaveBeenCalledTimes(1);
    }
  );

  it("falls back to the current region, exclusivity unknown, when availability rejects", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({ data: {} });
    getMusicsRegionsByIdAvailability.mockRejectedValue(new Error("offline"));

    const pageUrl = new URL("https://viewer.example/music/jp/1");
    const result = (await load({
      locals: {},
      params: { region: "jp", id: "1" },
      url: pageUrl,
      request: new Request(pageUrl),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as {
      availability: Promise<{ regions: string[]; regionLimited: boolean | null }>;
    };

    await expect(result.availability).resolves.toEqual({ regions: ["jp"], regionLimited: null });
  });

  it("server-renders the embed for Discord's crawler", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({
      data: {
        music: {
          id: "1",
          title: "Song title",
          assetbundleName: "jacket-1",
          composer: "Composer",
          creatorArtist: { name: "Artist" }
        },
        difficulties: [{ difficulty: "master", level: 33 }],
        vocals: [],
        tags: []
      }
    });

    const pageUrl = new URL("https://viewer.example/music/jp/1");
    const result = (await load({
      locals: {},
      params: { region: "jp", id: "1" },
      url: pageUrl,
      request: new Request(pageUrl, {
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)"
        }
      }),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as {
      seo: {
        title: string;
        imageUrl: string;
        canonicalUrl: string;
        inlineScriptHtml: string;
      } | null;
    };

    expect(result.seo).not.toBe(null);
    expect(result.seo?.title).toBe("Song title");
    expect(result.seo?.canonicalUrl).toBe("https://viewer.example/music/jp/1");
    expect(result.seo?.imageUrl).toContain("music/jacket");
    expect(result.seo?.inlineScriptHtml).toContain('id="discord:component-embed"');
  });

  it.each([
    ["a song JP holds", { data: ["en", "jp"] }, "sekai-jp-assets"],
    [
      "a region-exclusive song",
      { data: { regions: ["en"], regionLimited: true } },
      "sekai-en-assets"
    ],
    ["unknown availability", { error: new Error("offline") }, "sekai-en-assets"]
  ])(
    "takes the embed jacket of %s from the bucket that holds it",
    async (_, availability, bucket) => {
      getMusicsRegionsByIdAvailability.mockResolvedValue(availability);
      getMusicsByRegionByIdDetail.mockResolvedValue({
        data: { music: { id: "1", title: "Song title", assetbundleName: "jacket_s_1" } }
      });

      const pageUrl = new URL("https://viewer.example/music/en/1");
      const result = (await load({
        locals: {},
        params: { region: "en", id: "1" },
        url: pageUrl,
        request: new Request(pageUrl, {
          headers: {
            "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)"
          }
        }),
        cookies: { get: () => undefined },
        fetch: vi.fn()
      } as unknown as Parameters<typeof load>[0])) as { seo: { imageUrl: string } | null };

      expect(result.seo?.imageUrl).toBe(
        `https://assets.example.test/${bucket}/music/jacket/jacket_s_1/jacket_s_1.webp`
      );
      expect(getMusicsRegionsByIdAvailability).toHaveBeenCalledTimes(1);
    }
  );

  it("keeps the preview with the current region's jacket when availability is slow", async () => {
    vi.useFakeTimers();
    try {
      getMusicsRegionsByIdAvailability.mockReturnValue(new Promise(() => {}));
      getMusicsByRegionByIdDetail.mockResolvedValue({
        data: { music: { id: "1", title: "Song title", assetbundleName: "jacket_s_1" } }
      });

      const pageUrl = new URL("https://viewer.example/music/en/1");
      const resultPromise = load({
        locals: {},
        params: { region: "en", id: "1" },
        url: pageUrl,
        request: new Request(pageUrl, {
          headers: {
            "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)"
          }
        }),
        cookies: { get: () => undefined },
        fetch: vi.fn()
      } as unknown as Parameters<typeof load>[0]) as Promise<{
        seo: { title: string; imageUrl: string } | null;
      }>;
      await vi.advanceTimersByTimeAsync(1500);
      const result = await resultPromise;

      expect(result.seo?.title).toBe("Song title");
      expect(result.seo?.imageUrl).toBe(
        "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_1/jacket_s_1.webp"
      );
      expect(getMusicsRegionsByIdAvailability).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("passes through native vocal character names without a roster lookup", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({
      data: {
        music: { id: "812", title: "Song title", assetbundleName: "jacket-812" },
        vocals: [
          {
            id: 1856,
            musicId: 812,
            characters: [{ characterId: 3, characterType: "outside_character", name: "flower" }]
          },
          {
            id: 2097,
            musicId: 812,
            characters: [
              { characterId: 3, characterType: "game_character", name: "望月 穂波" },
              { characterId: 25, characterType: "game_character", name: "MEIKO" },
              { characterId: 1, characterType: "game_character", name: "星乃 一歌" },
              { characterId: 2, characterType: "game_character", name: "天馬 咲希" },
              { characterId: 4, characterType: "game_character", name: "日野森 志歩" }
            ],
            overrideCharas: [{ characterId: 3, characterType: "game_character", name: "望月 穂波" }]
          },
          {
            id: 2098,
            musicId: 812,
            characters: [
              { characterId: 99, characterType: "game_character", name: null },
              { characterId: 100 }
            ]
          }
        ]
      }
    });

    const pageUrl = new URL("https://viewer.example/music/jp/812");
    const loadArgs = {
      locals: {},
      params: { region: "jp", id: "812" },
      url: pageUrl,
      request: new Request(pageUrl),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];
    const result = (await load(loadArgs)) as {
      musicPayload: Promise<{ music: unknown }>;
    };
    const payload = await result.musicPayload;

    expect(payload.music).toMatchObject({
      id: "812",
      title: "Song title",
      vocals: [
        {
          characters: [{ characterId: 3, characterType: "outside_character", name: "flower" }]
        },
        {
          characters: [
            { characterId: 3, characterType: "game_character", name: "望月 穂波" },
            { characterId: 25, characterType: "game_character", name: "MEIKO" },
            { characterId: 1, characterType: "game_character", name: "星乃 一歌" },
            { characterId: 2, characterType: "game_character", name: "天馬 咲希" },
            { characterId: 4, characterType: "game_character", name: "日野森 志歩" }
          ],
          overrideChara: [{ characterId: 3, characterType: "game_character", name: "望月 穂波" }]
        },
        {
          characters: [
            { characterId: 99, characterType: "game_character", name: null },
            { characterId: 100, unit: "" }
          ]
        }
      ]
    });
    expect(getMusicsByRegionByIdDetail).toHaveBeenCalledTimes(1);
    expect(getMusicsByRegionByIdDetail).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "jp", id: "812" },
      query: { spoiler: false }
    });
    expect(getGameCharactersByRegionList).not.toHaveBeenCalled();
  });

  it("passes the page's spoiler query on to the detail API", async () => {
    getMusicsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const pageUrl = new URL("https://viewer.example/music/jp/812?spoiler=true");
    const result = (await load({
      locals: {},
      params: { region: "jp", id: "812" },
      url: pageUrl,
      request: new Request(pageUrl),
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as { musicPayload: Promise<unknown> };
    await result.musicPayload;

    expect(getMusicsByRegionByIdDetail).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "jp", id: "812" },
      query: { spoiler: true }
    });
  });
});

describe("music detail page cache", () => {
  const loadLocals = async () => {
    const locals: App.Locals = documentLocals();
    const pageUrl = new URL("https://viewer.example/music/jp/371");
    await load({
      locals,
      params: { region: "jp", id: "371" },
      url: pageUrl,
      request: new Request(pageUrl)
    } as unknown as Parameters<typeof load>[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getMusicsByRegionByIdDetail
      .mockReset()
      .mockResolvedValue({ data: { music: { id: "371", title: "S" } } });
    getMusicsRegionsByIdAvailability.mockReset().mockResolvedValue({ data: ["jp"] });
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockReset().mockResolvedValue([{ unit: "street", unitName: "VBS" }]);
    toUnitProfileMap.mockReset().mockReturnValue({ street: "VBS" });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded song cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    ["the song is not found", () => getMusicsByRegionByIdDetail.mockResolvedValue({ data: {} })],
    [
      "the song failed",
      () => getMusicsByRegionByIdDetail.mockResolvedValue({ error: { status: 500 } })
    ],
    [
      "the region availability answered an error",
      () => getMusicsRegionsByIdAvailability.mockResolvedValue({ error: { status: 503 } })
    ],
    [
      "the region availability failed",
      () => getMusicsRegionsByIdAvailability.mockRejectedValue(new Error("down"))
    ],
    ["the unit names are empty", () => toUnitProfileMap.mockReturnValue({})]
  ])("keeps the page out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });
});
