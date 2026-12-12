import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCardsByRegionList,
  getEventsByRegionById,
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getGachasByRegionList,
  getMusicsByRegionList
} = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  getEventsByRegionById: vi.fn(),
  getEventsByRegionByIdBonuses: vi.fn(),
  getEventsByRegionCurrent: vi.fn(),
  getGachasByRegionList: vi.fn(),
  getMusicsByRegionList: vi.fn()
}));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionList,
  getEventsByRegionById,
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getGachasByRegionList,
  getMusicsByRegionList
}));

const { getServerI18nText } = vi.hoisted(() => ({ getServerI18nText: vi.fn() }));
vi.mock("#lib/i18n/runtime.js", () => ({ getServerI18nText }));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

const { fetchUnitProfiles, toUnitProfileMap } = vi.hoisted(() => ({
  fetchUnitProfiles: vi.fn(),
  toUnitProfileMap: vi.fn()
}));
vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles, toUnitProfileMap }));

const { loadGameNews } = vi.hoisted(() => ({ loadGameNews: vi.fn() }));
vi.mock("#lib/server/game-news.js", () => ({ loadGameNews }));

import { GET } from "./+server";

describe("homepage region data endpoint", () => {
  beforeEach(() => {
    getCardsByRegionList.mockReset();
    getEventsByRegionCurrent.mockReset();
    getEventsByRegionById.mockReset();
    getEventsByRegionByIdBonuses.mockReset();
    getGachasByRegionList.mockReset();
    getMusicsByRegionList.mockReset();
    getServerI18nText.mockReset();
    getMasterApiBaseUrl.mockReset();
    fetchUnitProfiles.mockReset();
    toUnitProfileMap.mockReset();
    loadGameNews.mockReset();

    getCardsByRegionList.mockResolvedValue({ data: { items: [] } });
    getEventsByRegionCurrent.mockResolvedValue({ data: null });
    getEventsByRegionById.mockResolvedValue({ data: {} });
    getEventsByRegionByIdBonuses.mockResolvedValue({ data: {} });
    getGachasByRegionList.mockResolvedValue({
      data: {
        items: [
          {
            id: "ongoing-1",
            name: "Ongoing 1",
            startAt: "2026-01-01T00:00:00.000Z",
            endAt: "2999-01-01T00:00:00.000Z"
          },
          {
            id: "ongoing-2",
            name: "Ongoing 2",
            startAt: "2026-01-02T00:00:00.000Z",
            endAt: "2999-01-02T00:00:00.000Z"
          }
        ],
        pagination: { page: 1, page_size: 10, has_next: true }
      }
    });
    getMusicsByRegionList.mockResolvedValue({ data: { items: [] } });
    getServerI18nText.mockResolvedValue("translated");
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchUnitProfiles.mockResolvedValue([]);
    toUnitProfileMap.mockReturnValue({});
    loadGameNews.mockResolvedValue({ status: "empty" });
  });

  it("loads only the requested region when a region is selected", async () => {
    const response = await GET({
      params: { region: "en" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      region: "en",
      card: { region: "en" },
      latestData: { region: "en" },
      news: { status: "empty" }
    });
    expect(getCardsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "en" },
      query: {
        page: 1,
        page_size: 9,
        spoiler: false,
        sort_by: "releaseAt",
        sort_order: "desc"
      }
    });
    expect(getEventsByRegionCurrent).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "en" }
    });
    expect(getMusicsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "en" },
      query: {
        page: 1,
        page_size: 3,
        spoiler: false,
        sort_by: "publishedAt",
        sort_order: "desc"
      }
    });
    expect(loadGameNews).toHaveBeenCalledWith("en");
  });

  it("returns a no-event card for a 404 EVENT_NOT_FOUND answer on region switch", async () => {
    getEventsByRegionCurrent.mockResolvedValueOnce({
      error: { error: { code: "EVENT_NOT_FOUND", message: "current event not found" } },
      response: { status: 404 }
    });

    const response = await GET({
      params: { region: "kr" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof GET>[0]);
    const regionData = (await response.json()) as {
      card: { event: unknown; error: unknown; noEventMessage: unknown };
    };

    expect(regionData.card).toMatchObject({ event: null, error: null });
    expect(typeof regionData.card.noEventMessage).toBe("string");
  });

  it("adds the bonus attribute and cover character to the region-switch event card", async () => {
    getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 9, name: "Event" } });
    getEventsByRegionById.mockResolvedValueOnce({
      data: {
        id: 9,
        name: "Event",
        bannerGameCharacter: { gameCharacterId: 1, firstName: "Hoshino", givenName: "Ichika" }
      }
    });
    getEventsByRegionByIdBonuses.mockResolvedValueOnce({
      data: { eventDeckBonuses: [{ cardAttr: "cool" }, { cardAttr: "cool" }] }
    });

    const response = await GET({
      params: { region: "kr" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof GET>[0]);

    await expect(response.json()).resolves.toMatchObject({
      card: {
        region: "kr",
        event: {
          id: "9",
          bonusAttr: "cool",
          bannerGameCharacter: { id: 1, firstName: "Hoshino", givenName: "Ichika" }
        }
      }
    });
    expect(getEventsByRegionByIdBonuses).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "kr", id: "9" },
      signal: expect.any(AbortSignal)
    });
  });

  it("varies on Accept-Language only when the locale was detected from it", async () => {
    const request = (headers: Record<string, string>) =>
      GET({
        params: { region: "jp" },
        cookies: {
          get: (name: string) =>
            headers.cookie && name === "content_site_ui_locale" ? headers.cookie : undefined
        },
        request: new Request("http://localhost/api/home/jp", {
          headers: { "accept-language": headers.acceptLanguage ?? "" }
        }),
        fetch: vi.fn()
      } as unknown as Parameters<typeof GET>[0]);

    const detected = await request({ acceptLanguage: "ja-JP,ja;q=0.9" });
    expect(detected.headers.get("vary")).toBe("Accept-Language");
    expect(getServerI18nText).toHaveBeenCalledWith(
      "ja-JP",
      "homeEventDataUnavailable",
      expect.any(Function)
    );

    const saved = await request({ acceptLanguage: "ja-JP", cookie: "ko-KR" });
    expect(saved.headers.get("vary")).toBeNull();
    expect(getServerI18nText).toHaveBeenLastCalledWith(
      "ko-KR",
      "homeEventNoneRunning",
      expect.any(Function)
    );
  });

  it("uses the ongoing homepage gacha request and display limits", async () => {
    await GET({
      params: { region: "tw" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof GET>[0]);

    expect(getGachasByRegionList).toHaveBeenCalledTimes(1);
    expect(getGachasByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "tw" },
      query: {
        page: 1,
        page_size: 2,
        spoiler: false,
        ongoing: true,
        sort_by: "startAt",
        sort_order: "desc"
      }
    });
  });
});
