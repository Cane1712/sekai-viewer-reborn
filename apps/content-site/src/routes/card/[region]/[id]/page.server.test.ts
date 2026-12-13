import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionByIdDetail, getCardsRegionsByIdAvailability } = vi.hoisted(() => ({
  getCardsByRegionByIdDetail: vi.fn(),
  getCardsRegionsByIdAvailability: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionByIdDetail,
  getCardsRegionsByIdAvailability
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
import { PAGE_CACHE_HOLD_MS } from "#lib/server/page-cache.js";

import { load } from "./+page.server";

type CardPayload = {
  card: { title: string } | null;
  debugCardJson: null;
  error: string | null;
};

type CardPageLoadResult = {
  region: string;
  cardPayload: CardPayload | Promise<CardPayload>;
  unitProfiles: Record<string, string> | Promise<Record<string, string>>;
};

const runLoad = (region: string, id: string, { isDataRequest = false } = {}) =>
  load({
    locals: {},
    params: { region, id },
    cookies: { get: () => undefined },
    fetch: vi.fn(),
    isDataRequest
  } as unknown as Parameters<typeof load>[0]);

describe("card detail page load", () => {
  beforeEach(() => {
    getCardsByRegionByIdDetail.mockReset();
    getCardsRegionsByIdAvailability.mockReset();
    getCardsRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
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
      expect(getCardsByRegionByIdDetail).not.toHaveBeenCalled();
      expect(getCardsRegionsByIdAvailability).not.toHaveBeenCalled();
    }
  );

  it("normalizes an unknown region", async () => {
    getCardsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const result = (await runLoad("invalid", "1")) as CardPageLoadResult;

    expect(result.region).toBe("jp");
  });

  it.each([
    { failureMode: "error response", isDataRequest: true },
    { failureMode: "request rejection", isDataRequest: true },
    { failureMode: "error response", isDataRequest: false },
    { failureMode: "request rejection", isDataRequest: false }
  ] as const)(
    "returns the failed-load message key after a detail API $failureMode (data request: $isDataRequest)",
    async ({ failureMode, isDataRequest }) => {
      if (failureMode === "error response") {
        getCardsByRegionByIdDetail.mockResolvedValue({ error: new Error("upstream failure") });
      } else {
        getCardsByRegionByIdDetail.mockRejectedValue(new Error("network failure"));
      }

      const result = (await runLoad("invalid", "1", { isDataRequest })) as CardPageLoadResult;

      expect(result.region).toBe("jp");
      expect(result.cardPayload instanceof Promise).toBe(isDataRequest);
      expect(await result.cardPayload).toEqual({
        card: null,
        debugCardJson: null,
        error: "failedToLoadCardData"
      });
      expect(getCardsByRegionByIdDetail).toHaveBeenCalledWith({
        baseUrl: "https://master-api.test",
        path: { region: "jp", id: "1" }
      });
    }
  );
  it("does not report an error when the detail API succeeds", async () => {
    getCardsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const result = (await runLoad("jp", "1", { isDataRequest: true })) as CardPageLoadResult;

    await expect(result.cardPayload).resolves.toEqual({
      card: null,
      debugCardJson: null,
      error: null
    });
  });

  describe("first-screen data", () => {
    const cardData = { data: { card: { id: "1", prefix: "Card title" } } };

    afterEach(() => {
      vi.useRealTimers();
    });

    it("resolves the card and unit names before a document request renders", async () => {
      getCardsByRegionByIdDetail.mockResolvedValue(cardData);
      toUnitProfileMap.mockReturnValue({ street: "Vivid BAD SQUAD" });

      const result = (await runLoad("jp", "1")) as CardPageLoadResult;

      expect(result.cardPayload).not.toBeInstanceOf(Promise);
      expect((result.cardPayload as CardPayload).card?.title).toBe("Card title");
      expect((result.cardPayload as CardPayload).error).toBe(null);
      expect(result.unitProfiles).toEqual({ street: "Vivid BAD SQUAD" });
    });

    it("keeps streaming on a client navigation", async () => {
      getCardsByRegionByIdDetail.mockResolvedValue(cardData);

      const result = (await runLoad("jp", "1", { isDataRequest: true })) as CardPageLoadResult;

      expect(result.cardPayload).toBeInstanceOf(Promise);
      expect(result.unitProfiles).toBeInstanceOf(Promise);
      expect((await result.cardPayload).card?.title).toBe("Card title");
    });

    it("falls back to streaming when the upstream misses the budget", async () => {
      vi.useFakeTimers();
      let resolveDetail: (value: unknown) => void = () => undefined;
      getCardsByRegionByIdDetail.mockReturnValue(
        new Promise((resolve) => {
          resolveDetail = resolve;
        })
      );

      const pending = Promise.resolve(runLoad("jp", "1"));
      await vi.advanceTimersByTimeAsync(499);
      let settled = false;
      void pending.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      const result = (await pending) as CardPageLoadResult;

      expect(result.cardPayload).toBeInstanceOf(Promise);
      expect(result.unitProfiles).toBeInstanceOf(Promise);
      resolveDetail(cardData);
      expect((await result.cardPayload).card?.title).toBe("Card title");
    });

    it("streams slow unit names instead of holding the card back", async () => {
      vi.useFakeTimers();
      getCardsByRegionByIdDetail.mockResolvedValue(cardData);
      fetchUnitProfiles.mockReturnValue(new Promise(() => undefined));

      const pending = Promise.resolve(runLoad("jp", "1"));
      let settled = false;
      void pending.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(99);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      const result = (await pending) as CardPageLoadResult;

      expect((result.cardPayload as CardPayload).card?.title).toBe("Card title");
      expect(result.unitProfiles).toBeInstanceOf(Promise);
    });

    it("leaves a failed unit-profile request streamed for the page's fallback", async () => {
      getCardsByRegionByIdDetail.mockResolvedValue(cardData);
      fetchUnitProfiles.mockRejectedValue(new Error("unit profiles failed"));

      const result = (await runLoad("jp", "1")) as CardPageLoadResult;

      expect((result.cardPayload as CardPayload).card?.title).toBe("Card title");
      await expect(result.unitProfiles).rejects.toThrow("unit profiles failed");
    });
  });

  it("returns null seo for browsers to keep the streaming path", async () => {
    getCardsByRegionByIdDetail.mockResolvedValue({ data: {} });

    const pageUrl = new URL("https://viewer.example/card/jp/1");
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

  it("server-renders the trained embed for Discord's crawler", async () => {
    getCardsByRegionByIdDetail.mockResolvedValue({
      data: {
        card: {
          id: "1",
          prefix: "Card title",
          assetbundleName: "bundle-1",
          attr: "cool",
          flavorText: "Flavor text",
          cardRarity: { cardRarityType: "rarity_4" },
          character: { firstName: "Hatsune", givenName: "Miku" }
        }
      }
    });

    const pageUrl = new URL("https://viewer.example/card/jp/1?trained=true");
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
      trained: boolean;
      seo: {
        pageTitle: string;
        title: string;
        imageUrl: string;
        canonicalUrl: string;
        componentJson: string;
        inlineScriptHtml: string;
      } | null;
    };

    expect(result.trained).toBe(true);
    expect(result.seo).not.toBe(null);
    expect(result.seo?.title).toBe("Card title");
    expect(result.seo?.canonicalUrl).toBe("https://viewer.example/card/jp/1?trained=true");
    expect(result.seo?.imageUrl).toContain("after_training");
    expect(result.seo?.inlineScriptHtml).toContain('id="discord:component-embed"');

    const payload = JSON.parse(result.seo!.componentJson) as {
      component: { type: number };
    };
    expect(payload.component.type).toBe(17);
    expect(new TextEncoder().encode(result.seo!.componentJson).length).toBeLessThanOrEqual(3000);
  });

  describe("crawler embed", () => {
    const DISCORD_UA = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";
    const TWITTER_UA = "Twitterbot/1.0";

    type EmbedResult = {
      trained: boolean;
      seo: {
        pageTitle: string;
        metaLine?: string;
        imageUrl: string;
        canonicalUrl: string;
        componentJson: string;
        inlineScriptHtml: string;
      } | null;
    };

    const mockCard = (rarityType: string, initialSpecialTrainingStatus = "not_doing") =>
      getCardsByRegionByIdDetail.mockResolvedValue({
        data: {
          card: {
            id: "1",
            prefix: "Card title",
            assetbundleName: "bundle-1",
            attr: "cool",
            initialSpecialTrainingStatus,
            cardRarity: { cardRarityType: rarityType },
            character: { firstName: "Hatsune", givenName: "Miku" }
          }
        }
      });

    const fetch = vi.fn();
    const runCrawlerLoad = async (
      userAgent: string,
      search = "",
      localeCookie?: string
    ): Promise<EmbedResult> => {
      const pageUrl = new URL(`https://viewer.example/card/jp/1${search}`);
      return (await load({
        locals: {},
        params: { region: "jp", id: "1" },
        url: pageUrl,
        request: new Request(pageUrl, {
          headers: { "user-agent": userAgent, "accept-language": "ko-KR" }
        }),
        cookies: { get: () => localeCookie },
        fetch
      } as unknown as Parameters<typeof load>[0])) as EmbedResult;
    };

    const metaLineOf = (result: EmbedResult): string => {
      const payload = JSON.parse(result.seo!.componentJson) as {
        component: { components: { type: number; content?: string }[] };
      };
      return payload.component.components[0].content ?? "";
    };

    it.each([
      {
        name: "a 1-star card ignores ?trained",
        rarity: "rarity_1",
        status: "not_doing",
        search: "?trained=true",
        trained: false
      },
      {
        name: "a birthday card ignores ?trained",
        rarity: "rarity_birthday",
        status: "not_doing",
        search: "?trained=true",
        trained: false
      },
      {
        name: "a 4-star card without ?trained stays normal",
        rarity: "rarity_4",
        status: "not_doing",
        search: "",
        trained: false
      },
      {
        name: "a 4-star card with ?trained is trained",
        rarity: "rarity_4",
        status: "not_doing",
        search: "?trained=true",
        trained: true
      },
      {
        name: "a trained-only card is trained without ?trained",
        rarity: "rarity_4",
        status: "done",
        search: "",
        trained: true
      }
    ])("resolves trained art: $name", async ({ rarity, status, search, trained }) => {
      mockCard(rarity, status);

      const result = await runCrawlerLoad(DISCORD_UA, search);

      expect(result.seo?.imageUrl).toContain(trained ? "card_after_training" : "card_normal");
      expect(result.seo?.canonicalUrl).toBe(
        `https://viewer.example/card/jp/1${trained ? "?trained=true" : ""}`
      );
      expect(metaLineOf(result).includes("Trained")).toBe(trained);
      expect(metaLineOf(result)).toContain("Cool");
    });

    it("uses the bundled English labels whatever the visitor's language", async () => {
      mockCard("rarity_4");

      const result = await runCrawlerLoad(DISCORD_UA, "", "ja-JP");

      expect(result.seo?.pageTitle).toContain("Cards");
      expect(result.seo?.componentJson).toContain('"label":"Open"');
      expect(fetch).not.toHaveBeenCalled();
    });

    it("gives other link-preview crawlers OG data without the Discord component", async () => {
      mockCard("rarity_4");

      const result = await runCrawlerLoad(TWITTER_UA);

      expect(result.seo).not.toBe(null);
      expect(result.seo?.imageUrl).toContain("card_normal");
      expect(result.seo?.inlineScriptHtml).toBe("");
      expect(result.seo?.componentJson).toBe("");
    });

    it("does not build an embed for a normal browser", async () => {
      mockCard("rarity_4");

      const result = await runCrawlerLoad("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0");

      expect(result.seo).toBe(null);
    });
  });

  describe("page cache", () => {
    const cardData = { data: { card: { id: "1", prefix: "Card title" } } };
    const loadWithLocals = async (isDataRequest = false, locals: App.Locals = documentLocals()) => {
      const pageUrl = new URL("https://viewer.example/card/jp/1");
      const result = (await load({
        locals,
        params: { region: "jp", id: "1" },
        url: pageUrl,
        request: new Request(pageUrl),
        isDataRequest
      } as unknown as Parameters<typeof load>[0])) as CardPageLoadResult;
      return Object.assign(locals, { result });
    };

    beforeEach(() => {
      setPageCache("true");
      getCardsByRegionByIdDetail.mockResolvedValue(cardData);
      toUnitProfileMap.mockReturnValue({ street: "Vivid BAD SQUAD" });
    });
    afterEach(() => {
      setPageCache("");
      vi.useRealTimers();
    });

    it("leaves a document that carries the card and its unit names cacheable", async () => {
      expect((await loadWithLocals()).pageCache).toBeUndefined();
    });

    it.each([
      ["the card is not found", () => getCardsByRegionByIdDetail.mockResolvedValue({ data: {} })],
      [
        "the card failed",
        () => getCardsByRegionByIdDetail.mockResolvedValue({ error: { status: 500 } })
      ],
      ["the unit names are empty", () => toUnitProfileMap.mockReturnValue({})],
      [
        "the unit names failed",
        () => fetchUnitProfiles.mockRejectedValue(new Error("unit profiles failed"))
      ],
      [
        "the region availability failed",
        () => getCardsRegionsByIdAvailability.mockRejectedValue(new Error("down"))
      ],
      [
        "the region availability answered an error",
        () => getCardsRegionsByIdAvailability.mockResolvedValue({ error: { status: 503 } })
      ]
    ])("keeps the document out of the cache when %s", async (_name, arrange) => {
      arrange();
      expect((await loadWithLocals()).pageCache).toBe("skip");
    });

    it("never caches the skeleton of a card over the hold", async () => {
      vi.useFakeTimers();
      getCardsByRegionByIdDetail.mockReturnValue(new Promise(() => undefined));
      let settled = false;
      const pending = loadWithLocals().then((locals) => {
        settled = true;
        return locals;
      });
      await vi.advanceTimersByTimeAsync(PAGE_CACHE_HOLD_MS - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect((await pending).pageCache).toBe("skip");
    });

    it("waits past the 500 ms first-screen budget for a complete, cacheable render", async () => {
      vi.useFakeTimers();
      getCardsByRegionByIdDetail.mockReturnValue(
        new Promise((resolve) => setTimeout(() => resolve(cardData), 1000))
      );
      fetchUnitProfiles.mockReturnValue(
        new Promise((resolve) => setTimeout(() => resolve([{ unit: "street" }]), 1500))
      );
      const locals = documentLocals();
      const pending = load({
        locals,
        params: { region: "jp", id: "1" },
        url: new URL("https://viewer.example/card/jp/1"),
        request: new Request("https://viewer.example/card/jp/1"),
        isDataRequest: false
      } as unknown as Parameters<typeof load>[0]) as Promise<{
        cardPayload: unknown;
        unitProfiles: unknown;
      }>;
      await vi.advanceTimersByTimeAsync(1500);
      const result = await pending;

      expect(result.cardPayload).toMatchObject({ card: { id: "1" } });
      expect(result.unitProfiles).toEqual({ street: "Vivid BAD SQUAD" });
      expect(locals.pageCache).toBeUndefined();
    });

    it("resolves an eligible data request like a document", async () => {
      const locals = await loadWithLocals(true);
      expect(locals.pageCache).toBeUndefined();
      expect(locals.result.cardPayload).toMatchObject({ card: { id: "1" } });
      expect(locals.result.unitProfiles).toEqual({ street: "Vivid BAD SQUAD" });
    });

    it("keeps a not-found data request out of the cache", async () => {
      getCardsByRegionByIdDetail.mockResolvedValue({ data: {} });
      expect((await loadWithLocals(true)).pageCache).toBe("skip");
    });

    it("streams and decides nothing on a data request the edge does not cache", async () => {
      getCardsByRegionByIdDetail.mockResolvedValue({ data: {} });
      const locals = await loadWithLocals(true, { pageCacheEligible: false });
      expect(locals.pageCache).toBeUndefined();
      expect(locals.result.cardPayload instanceof Promise).toBe(true);
    });
  });
});
