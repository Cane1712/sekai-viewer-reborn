import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDetail, EventRelatedData } from "#lib/domain/event-detail.js";

const {
  getEventsByRegionByIdDetail,
  getEventsByRegionByIdHonorBonuses,
  getEventsRegionsByIdAvailability
} = vi.hoisted(() => ({
  getEventsByRegionByIdDetail: vi.fn(),
  getEventsByRegionByIdHonorBonuses: vi.fn(),
  getEventsRegionsByIdAvailability: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getEventsByRegionByIdDetail,
  getEventsByRegionByIdHonorBonuses,
  getEventsRegionsByIdAvailability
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
import { DISCORD_SEO_BUDGET_MS } from "#lib/seo/discord-embed.js";

type EventPageLoadResult = {
  region: string;
  eventPayload: Promise<{
    event: EventDetail | null;
    relatedData: EventRelatedData | null;
    debugEventJson: string | null;
    error: string | null;
  }>;
};

const runLoad = (region: string, id: string) =>
  load({
    locals: {},
    params: { region, id },
    cookies: { get: () => undefined },
    fetch: vi.fn()
  } as unknown as Parameters<typeof load>[0]);

describe("event detail page load", () => {
  beforeEach(() => {
    getEventsByRegionByIdDetail.mockReset();
    getEventsByRegionByIdHonorBonuses.mockReset();
    getEventsRegionsByIdAvailability.mockReset();
    getEventsRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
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
      await expect(runLoad("jp", id)).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getEventsByRegionByIdDetail).not.toHaveBeenCalled();
      expect(getEventsRegionsByIdAvailability).not.toHaveBeenCalled();
    }
  );

  it("normalizes an unknown region", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const result = (await runLoad("invalid", "1")) as EventPageLoadResult;

    expect(result.region).toBe("jp");
  });

  it.each(["error response", "request rejection"] as const)(
    "returns the failed-load message key after a detail API %s",
    async (failureMode) => {
      if (failureMode === "error response") {
        getEventsByRegionByIdDetail.mockResolvedValue({ error: new Error("upstream failure") });
      } else {
        getEventsByRegionByIdDetail.mockRejectedValue(new Error("network failure"));
      }

      const result = (await runLoad("invalid", "1")) as EventPageLoadResult;

      expect(result.region).toBe("jp");
      await expect(result.eventPayload).resolves.toEqual({
        event: null,
        relatedData: null,
        debugEventJson: null,
        error: "failedToLoadEventData"
      });
      expect(getEventsByRegionByIdDetail).toHaveBeenCalledWith({
        baseUrl: "https://master-api.test",
        path: { region: "jp", id: "1" }
      });
    }
  );
  it("does not report an error when the detail API succeeds", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const result = (await runLoad("jp", "1")) as EventPageLoadResult;

    await expect(result.eventPayload).resolves.toEqual({
      event: null,
      relatedData: null,
      debugEventJson: null,
      error: null
    });
  });

  it("replaces aggregate honor bonus stubs with the read-only enriched response", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: { id: 123, name: "Event" },
        bonuses: {
          eventHonorBonuses: [{ honorId: 42, bonusRate: 25 }]
        }
      }
    });
    getEventsByRegionByIdHonorBonuses.mockResolvedValue({
      data: {
        items: [
          {
            honorId: 42,
            bonusRate: 25,
            honor: {
              id: 42,
              name: "Event Honor",
              assetbundleName: "honor_bundle",
              group: {
                name: "Event Group",
                honorType: "rank_match",
                backgroundAssetbundleName: "group_background"
              }
            }
          }
        ]
      }
    });

    const result = (await runLoad("tw", "123")) as EventPageLoadResult;

    await expect(result.eventPayload).resolves.toMatchObject({
      error: null,
      event: { id: "123", title: "Event" },
      relatedData: {
        honorBonusesLoadFailed: false,
        bonuses: {
          honorBonusCount: 1,
          honorBonuses: [
            {
              honorId: 42,
              bonusRate: 25,
              honor: {
                id: 42,
                name: "Event Honor",
                assetBundleName: "honor_bundle",
                group: {
                  name: "Event Group",
                  honorType: "rank_match",
                  backgroundAssetBundleName: "group_background"
                }
              }
            }
          ]
        }
      }
    });
    expect(getEventsByRegionByIdHonorBonuses).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "tw", id: "123" }
    });
  });

  it.each(["error response", "request rejection"] as const)(
    "retains safe aggregate honor bonus data when enrichment has a %s",
    async (failureMode) => {
      getEventsByRegionByIdDetail.mockResolvedValue({
        data: {
          event: { id: 123, name: "Event" },
          bonuses: {
            eventHonorBonuses: [{ honorId: 42, bonusRate: 25 }]
          }
        }
      });
      if (failureMode === "error response") {
        getEventsByRegionByIdHonorBonuses.mockResolvedValue({
          error: new Error("upstream failure")
        });
      } else {
        getEventsByRegionByIdHonorBonuses.mockRejectedValue(new Error("network failure"));
      }

      const result = (await runLoad("tw", "123")) as EventPageLoadResult;

      await expect(result.eventPayload).resolves.toMatchObject({
        error: null,
        relatedData: {
          honorBonusesLoadFailed: true,
          bonuses: {
            honorBonusCount: 1,
            honorBonuses: [{ honorId: 42, bonusRate: 25, honor: null }]
          }
        }
      });
    }
  );

  it("does not request honor bonus enrichment when the aggregate reports no bonuses", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: { id: 123, name: "Event" },
        bonuses: { eventHonorBonuses: [] }
      }
    });

    const result = (await runLoad("tw", "123")) as EventPageLoadResult;

    await expect(result.eventPayload).resolves.toMatchObject({
      error: null,
      relatedData: {
        honorBonusesLoadFailed: false,
        bonuses: { honorBonusCount: 0 }
      }
    });
    expect(getEventsByRegionByIdHonorBonuses).not.toHaveBeenCalled();
  });

  it("keeps an empty successful enrichment response distinct from a failure", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: { id: 123, name: "Event" },
        bonuses: {
          eventHonorBonuses: [{ honorId: 42, bonusRate: 25 }]
        }
      }
    });
    getEventsByRegionByIdHonorBonuses.mockResolvedValue({ data: { items: [] } });

    const result = (await runLoad("tw", "123")) as EventPageLoadResult;

    await expect(result.eventPayload).resolves.toMatchObject({
      error: null,
      relatedData: {
        honorBonusesLoadFailed: false,
        bonuses: {
          honorBonusCount: 1,
          honorBonuses: [{ honorId: 42, bonusRate: 25, honor: null }]
        }
      }
    });
  });

  it("marks malformed successful enrichment data unavailable and preserves aggregate bonuses", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: { id: 123, name: "Event" },
        bonuses: {
          eventHonorBonuses: [{ honorId: 42, bonusRate: 25 }]
        }
      }
    });
    getEventsByRegionByIdHonorBonuses.mockResolvedValue({ data: "invalid response" });

    const result = (await runLoad("tw", "123")) as EventPageLoadResult;

    await expect(result.eventPayload).resolves.toMatchObject({
      error: null,
      relatedData: {
        honorBonusesLoadFailed: true,
        bonuses: {
          honorBonusCount: 1,
          honorBonuses: [{ honorId: 42, bonusRate: 25, honor: null }]
        }
      }
    });
  });

  it("keeps each event song's supported available regions", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: { id: "1", name: "Event title" },
        musics: {
          items: [
            { musicId: 1, assetbundleName: "jacket_s_001", availableRegions: ["en", "jp", "xx"] },
            { musicId: 2, assetbundleName: "jacket_s_002" }
          ]
        }
      }
    });

    const result = (await runLoad("en", "1")) as EventPageLoadResult;
    const payload = await result.eventPayload;

    expect(payload.relatedData?.musics.map((music) => music.availableRegions)).toEqual([
      ["jp", "en"],
      []
    ]);
  });

  it("server-renders the embed for Discord's crawler", async () => {
    getEventsByRegionByIdDetail.mockResolvedValue({
      data: {
        event: {
          id: "1",
          name: "Event title",
          assetbundleName: "event-1",
          unitName: "Leo/need",
          eventType: "marathon"
        }
      }
    });

    const pageUrl = new URL("https://viewer.example/event/jp/1");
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
    expect(result.seo?.title).toBe("Event title");
    expect(result.seo?.canonicalUrl).toBe("https://viewer.example/event/jp/1");
    expect(result.seo?.imageUrl).toContain("home/banner");
    expect(result.seo?.inlineScriptHtml).toContain('id="discord:component-embed"');
  });

  describe("crawler fallback", () => {
    const DISCORD_UA = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";

    type CrawlerResult = EventPageLoadResult & {
      seo: { inlineScriptHtml: string } | null;
      availableRegions: Promise<string[]>;
    };

    const runCrawlerLoad = (id: string, userAgent = DISCORD_UA) => {
      const pageUrl = new URL(`https://viewer.example/event/jp/${id}`);
      return load({
        locals: {},
        params: { region: "jp", id },
        url: pageUrl,
        request: new Request(pageUrl, { headers: { "user-agent": userAgent } }),
        cookies: { get: () => undefined },
        fetch: vi.fn()
      } as unknown as Parameters<typeof load>[0]) as Promise<CrawlerResult>;
    };

    const eventResponse = {
      data: {
        event: {
          id: "1",
          name: "Event title",
          assetbundleName: "event-1",
          unitName: "Leo/need",
          eventType: "marathon"
        }
      }
    };

    it("answers 404 for a crawler with an empty id", async () => {
      await expect(runCrawlerLoad("")).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getEventsByRegionByIdDetail).not.toHaveBeenCalled();
      expect(getEventsRegionsByIdAvailability).not.toHaveBeenCalled();
    });

    it("still resolves the real payload when the embed misses its time budget", async () => {
      vi.useFakeTimers();
      try {
        let release: () => void = () => {};
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        getEventsByRegionByIdDetail.mockReturnValue(gate.then(() => eventResponse));

        const pending = runCrawlerLoad("1");
        await vi.advanceTimersByTimeAsync(DISCORD_SEO_BUDGET_MS + 100);
        const result = await pending;

        expect(result.seo).toBe(null);

        release();
        const payload = await result.eventPayload;
        expect(payload.error).toBe(null);
        expect(payload.event?.title).toBe("Event title");
        expect(getEventsByRegionByIdDetail).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it("uses the bundled English labels and omits the component for non-Discord crawlers", async () => {
      getEventsByRegionByIdDetail.mockResolvedValue(eventResponse);

      const discord = await runCrawlerLoad("1");
      const twitter = await runCrawlerLoad("1", "Twitterbot/1.0");

      expect(discord.seo?.inlineScriptHtml).toContain('"label":"Open"');
      expect(discord.seo?.inlineScriptHtml).toContain("Marathon");
      expect(twitter.seo).not.toBe(null);
      expect(twitter.seo?.inlineScriptHtml).toBe("");
    });
  });
});

describe("event detail page cache", () => {
  const eventData = {
    data: {
      event: { id: 123, name: "Event" },
      bonuses: { eventHonorBonuses: [{ honorId: 42, bonusRate: 25 }] }
    }
  };
  const loadLocals = async () => {
    const locals: App.Locals = documentLocals();
    await load({ locals, params: { region: "jp", id: "123" } } as unknown as Parameters<
      typeof load
    >[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getEventsByRegionByIdDetail.mockReset().mockResolvedValue(eventData);
    getEventsByRegionByIdHonorBonuses.mockReset().mockResolvedValue({ data: { items: [] } });
    getEventsRegionsByIdAvailability.mockReset().mockResolvedValue({ data: ["jp"] });
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockReset().mockResolvedValue([{ unit: "street", unitName: "VBS" }]);
    toUnitProfileMap.mockReset().mockReturnValue({ street: "VBS" });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded event cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    ["the event is not found", () => getEventsByRegionByIdDetail.mockResolvedValue({ data: {} })],
    [
      "the event failed",
      () => getEventsByRegionByIdDetail.mockResolvedValue({ error: { status: 500 } })
    ],
    [
      "the honor bonuses failed",
      () => getEventsByRegionByIdHonorBonuses.mockRejectedValue(new Error("down"))
    ],
    ["the unit names are empty", () => toUnitProfileMap.mockReturnValue({})],
    ["the unit names failed", () => fetchUnitProfiles.mockRejectedValue(new Error("down"))]
  ])("keeps the page out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });
});
