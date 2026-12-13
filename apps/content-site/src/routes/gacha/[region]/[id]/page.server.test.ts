import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionById, getGachasByRegionById, getGachasRegionsByIdAvailability } =
  vi.hoisted(() => ({
    getCardsByRegionById: vi.fn(),
    getGachasByRegionById: vi.fn(),
    getGachasRegionsByIdAvailability: vi.fn()
  }));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionById,
  getGachasByRegionById,
  getGachasRegionsByIdAvailability
}));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

describe("gacha detail page load", () => {
  beforeEach(() => {
    getCardsByRegionById.mockReset();
    getGachasByRegionById.mockReset();
    getGachasRegionsByIdAvailability.mockReset();
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      // The load is synchronous; a settled promise turns its 404 into a rejection.
      await expect(
        Promise.resolve().then(() =>
          load({
            locals: {},
            params: { region: "jp", id },
            cookies: { get: () => undefined },
            fetch: vi.fn()
          } as unknown as Parameters<typeof load>[0])
        )
      ).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getGachasByRegionById).not.toHaveBeenCalled();
      expect(getGachasRegionsByIdAvailability).not.toHaveBeenCalled();
    }
  );

  it("preserves special-training metadata on pickup cards", async () => {
    getGachasByRegionById.mockResolvedValue({
      data: {
        id: "1",
        gachaPickups: [{ cardId: "card-1", weight: 1 }]
      }
    });
    getGachasRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    getCardsByRegionById.mockResolvedValue({
      data: {
        id: "card-1",
        prefix: "Trained pickup",
        assetbundleName: "trained_pickup",
        attr: "cute",
        cardRarity: { cardRarityType: "rarity_4" },
        initialSpecialTrainingStatus: "done"
      }
    });

    const result = (await load({
      locals: {},
      params: { region: "jp", id: "1" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as {
      gachaPayload: Promise<{
        pickupCards: {
          cardId: string | null;
          initialSpecialTrainingStatus: string | null;
        }[];
      }>;
    };

    const payload = await result.gachaPayload;
    expect(payload.pickupCards).toEqual([
      expect.objectContaining({ cardId: "card-1", initialSpecialTrainingStatus: "done" })
    ]);
  });

  it("sends no translated text: the page translates its messages itself", async () => {
    getGachasByRegionById.mockResolvedValue({ data: { id: "1", gachaPickups: [] } });
    getGachasRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    const fetch = vi.fn();

    const result = await load({
      locals: {},
      params: { region: "jp", id: "1" },
      cookies: { get: () => "ja-JP" },
      fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(Object.keys(result as object).sort()).toEqual([
      "availableRegions",
      "gachaId",
      "gachaPayload",
      "region",
      "regionLabel"
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("gacha detail page cache", () => {
  const loadLocals = async () => {
    const locals: App.Locals = documentLocals();
    await load({ locals, params: { region: "jp", id: "1" } } as unknown as Parameters<
      typeof load
    >[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getGachasByRegionById.mockReset().mockResolvedValue({
      data: { id: "1", gachaPickups: [{ cardId: "card-1", weight: 1 }] }
    });
    getGachasRegionsByIdAvailability.mockReset().mockResolvedValue({ data: ["jp"] });
    getCardsByRegionById.mockReset().mockResolvedValue({ data: { id: "card-1", prefix: "Card" } });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded gacha cacheable", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
  });

  it.each([
    [
      "the gacha is not found",
      () => getGachasByRegionById.mockResolvedValue({ error: { status: 404 } })
    ],
    [
      "the region availability failed",
      () => getGachasRegionsByIdAvailability.mockResolvedValue({ error: { status: 503 } })
    ],
    [
      "a pickup card answered an error",
      () => getCardsByRegionById.mockResolvedValue({ error: { status: 500 } })
    ],
    ["a pickup card failed", () => getCardsByRegionById.mockRejectedValue(new Error("down"))]
  ])("keeps the page out of the cache when %s", async (_name, arrange) => {
    arrange();
    expect((await loadLocals()).pageCache).toBe("skip");
  });
});
