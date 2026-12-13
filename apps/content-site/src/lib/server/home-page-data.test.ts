import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const { fetchUnitProfiles, toUnitProfileMap } = vi.hoisted(() => ({
  fetchUnitProfiles: vi.fn(),
  toUnitProfileMap: vi.fn()
}));

vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles, toUnitProfileMap }));

const { loadGameNews } = vi.hoisted(() => ({ loadGameNews: vi.fn() }));
vi.mock("#lib/server/game-news.js", () => ({ loadGameNews }));

import {
  fetchLatestGachas,
  fetchRegionLatestData,
  getEventBonusAttr,
  isHomeLatestDataIncomplete,
  STAGE_EXTRA_TIMEOUT_MS,
  loadHomeLatestData,
  loadHomeNews,
  loadHomeRegionEventCard,
  parseRegionVersions,
  parseVersionsByRegion,
  type RegionLatestData
} from "./home-page-data";

const BASE_URL = "https://master-api.test";
const REGION = "jp" as const;
const NOW = Date.parse("2026-09-05T12:00:00.000Z");

const homeRegionOptions = {
  baseUrl: BASE_URL,
  region: REGION
};

describe("home page data", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    getCardsByRegionList.mockReset();
    getEventsByRegionCurrent.mockReset();
    getEventsByRegionById.mockReset();
    getEventsByRegionByIdBonuses.mockReset();
    getGachasByRegionList.mockReset();
    getMusicsByRegionList.mockReset();
    fetchUnitProfiles.mockReset();
    toUnitProfileMap.mockReset();
    loadGameNews.mockReset();

    getCardsByRegionList.mockResolvedValue({ data: { items: [] } });
    getEventsByRegionCurrent.mockResolvedValue({ data: null });
    getEventsByRegionById.mockResolvedValue({ data: {} });
    getEventsByRegionByIdBonuses.mockResolvedValue({ data: {} });
    getGachasByRegionList.mockResolvedValue({ data: { items: [] } });
    getMusicsByRegionList.mockResolvedValue({ data: { items: [] } });
    fetchUnitProfiles.mockResolvedValue([]);
    toUnitProfileMap.mockReturnValue({});
    loadGameNews.mockResolvedValue({ status: "empty" });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("version parsing", () => {
    it("supports aliases, numeric CDN versions, and invalid payloads", () => {
      expect(parseRegionVersions(null)).toBeNull();
      expect(
        parseRegionVersions({
          app_version: " 1.0.0 ",
          dataVersion: "2.0.0",
          asset_version: "3.0.0",
          cdnVersion: 4
        })
      ).toEqual({
        appVersion: " 1.0.0 ",
        dataVersion: "2.0.0",
        assetVersion: "3.0.0",
        cdnVersion: "4"
      });

      expect(parseVersionsByRegion(null)).toEqual({});
      expect(
        parseVersionsByRegion({
          jp: { data_version: "jp-data" },
          cn: "invalid"
        })
      ).toMatchObject({
        jp: {
          appVersion: null,
          dataVersion: "jp-data",
          assetVersion: null,
          cdnVersion: null
        },
        en: null,
        tw: null,
        kr: null,
        cn: null
      });
    });
  });

  describe("gacha loading", () => {
    it("returns the display limit of valid ongoing gachas without a fallback request", async () => {
      getGachasByRegionList.mockResolvedValueOnce({
        data: {
          items: [
            {
              id: 100,
              name: "New ongoing",
              assetbundleName: "gacha_new",
              startAt: NOW,
              endAt: NOW + 10_000
            },
            {
              id: "older",
              name: "Older ongoing",
              startAt: NOW - 10_000,
              endAt: NOW + 20_000
            },
            null,
            { id: "future", name: "Future", startAt: NOW + 1, endAt: NOW + 2 }
          ]
        }
      });

      const gachas = await fetchLatestGachas(BASE_URL, REGION, false);

      expect(getGachasByRegionList).toHaveBeenCalledTimes(1);
      expect(gachas.map((gacha) => gacha.id)).toEqual(["100", "older"]);
      expect(gachas[0]).toMatchObject({
        name: "New ongoing",
        assetBundleName: "gacha_new"
      });
    });

    it("fills the remaining slots from the latest query and filters invalid items", async () => {
      getGachasByRegionList.mockResolvedValueOnce({ data: { items: [] } }).mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ended",
              name: "Ended",
              startAt: NOW - 2_000,
              endAt: NOW - 1_000
            },
            { name: "Missing id" },
            { id: "future", name: "Future", startAt: NOW + 1, endAt: NOW + 2 }
          ]
        }
      });

      const gachas = await fetchLatestGachas(BASE_URL, REGION, false);
      const requests = getGachasByRegionList.mock.calls.map(([request]) => request);

      expect(requests).toHaveLength(2);
      expect(requests[1].query).toMatchObject({ page: 1, page_size: 2 });
      expect(gachas.map((gacha) => gacha.id)).toEqual(["ended"]);
    });

    it("returns no items when both gacha requests report errors", async () => {
      getGachasByRegionList
        .mockResolvedValueOnce({ error: { status: 503 } })
        .mockResolvedValueOnce({ data: null });

      await expect(fetchLatestGachas(BASE_URL, REGION, false)).resolves.toEqual([]);
      expect(getGachasByRegionList).toHaveBeenCalledTimes(2);
    });
  });

  describe("latest data loading", () => {
    it.each([
      [{ cards: [1], musics: [1], gachas: [1] }, false],
      [{ cards: [], musics: [1], gachas: [1] }, true],
      [{ cards: [1], musics: [], gachas: [1] }, true],
      [{ cards: [1], musics: [1], gachas: [] }, true]
    ])("reads %j as incomplete: %s", (lists, incomplete) => {
      expect(
        isHomeLatestDataIncomplete({ region: REGION, ...lists } as unknown as RegionLatestData)
      ).toBe(incomplete);
    });

    it("parses card rarity metadata and music aliases while filtering malformed items", async () => {
      getGachasByRegionList.mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ongoing",
              name: "Ongoing",
              startAt: NOW - 1_000,
              endAt: NOW + 1_000
            },
            {
              id: "ongoing-2",
              name: "Ongoing 2",
              startAt: NOW - 2_000,
              endAt: NOW + 2_000
            }
          ]
        }
      });
      getCardsByRegionList.mockResolvedValue({
        data: {
          items: [
            {
              id: 1,
              prefix: "Card one",
              character: { firstName: "Hoshino", givenName: "Ichika" },
              assetBundleName: "card_one",
              attr: "cute",
              cardRarity: { cardRarityType: "rarity_4" },
              initial_special_training_status: "done",
              archivePublishedAt: 10
            },
            {
              id: "card-two",
              cardRarity: { cardRarityType: "unknown" },
              releaseAt: "2026-09-01T00:00:00.000Z"
            },
            { id: "card-no-rarity" },
            {},
            null
          ]
        }
      });
      getMusicsByRegionList.mockResolvedValue({
        data: {
          items: [
            {
              id: 2,
              title: "Song",
              assetbundleName: "song",
              composer: "Composer",
              publishedAt: 20,
              availableRegions: ["kr", "xx", "jp", 1]
            },
            { id: 3, availableRegions: { region: "tw" } },
            {},
            null
          ]
        }
      });

      const result = await fetchRegionLatestData(BASE_URL, REGION, false);

      expect(result).toEqual({
        region: REGION,
        cards: [
          {
            id: "1",
            prefix: "Card one",
            characterName: "Hoshino Ichika",
            assetBundleName: "card_one",
            attr: "cute",
            rarityType: "rarity_4",
            initialSpecialTrainingStatus: "done",
            releaseAt: 10
          },
          {
            id: "card-two",
            prefix: null,
            characterName: null,
            assetBundleName: null,
            attr: null,
            rarityType: "unknown",
            initialSpecialTrainingStatus: null,
            releaseAt: "2026-09-01T00:00:00.000Z"
          },
          {
            id: "card-no-rarity",
            prefix: null,
            characterName: null,
            assetBundleName: null,
            attr: null,
            rarityType: null,
            initialSpecialTrainingStatus: null,
            releaseAt: null
          }
        ],
        musics: [
          {
            id: "2",
            title: "Song",
            assetBundleName: "song",
            composer: "Composer",
            publishedAt: 20,
            availableRegions: ["jp", "kr"]
          },
          {
            id: "3",
            title: null,
            assetBundleName: null,
            composer: null,
            publishedAt: null,
            availableRegions: []
          }
        ],
        gachas: [
          expect.objectContaining({ id: "ongoing" }),
          expect.objectContaining({ id: "ongoing-2" })
        ]
      });
    });

    it.each([false, true])("asks every latest-data list for spoiler=%s", async (spoiler) => {
      getCardsByRegionList.mockResolvedValueOnce({ data: { items: [] } });
      getMusicsByRegionList.mockResolvedValueOnce({ data: { items: [] } });
      getGachasByRegionList.mockResolvedValue({ data: { items: [] } });

      await fetchRegionLatestData(BASE_URL, REGION, spoiler);

      for (const list of [getCardsByRegionList, getMusicsByRegionList, getGachasByRegionList]) {
        for (const [request] of list.mock.calls) {
          expect(request.query).toMatchObject({ spoiler });
        }
      }
      expect(getGachasByRegionList).toHaveBeenCalled();
    });

    it("uses empty lists for malformed list payloads and isolates request failures", async () => {
      getCardsByRegionList.mockResolvedValueOnce({ data: null });
      getMusicsByRegionList.mockResolvedValueOnce({ data: { items: "invalid" } });
      getGachasByRegionList.mockResolvedValueOnce({ data: { items: [] } });

      await expect(fetchRegionLatestData(BASE_URL, REGION, false)).resolves.toEqual({
        region: REGION,
        cards: [],
        musics: [],
        gachas: []
      });

      getCardsByRegionList.mockRejectedValueOnce(new Error("cards unavailable"));

      await expect(loadHomeLatestData(BASE_URL, REGION, false)).resolves.toEqual({
        region: REGION,
        cards: [],
        musics: [],
        gachas: []
      });
    });
  });

  describe("event card loading", () => {
    it("parses nested event and unit data and keeps the profile map", async () => {
      const unitProfiles = { "leo/need": "Leo/need" };
      fetchUnitProfiles.mockResolvedValueOnce([{ unit: "leo/need", unitName: "Leo/need" }]);
      toUnitProfileMap.mockReturnValueOnce(unitProfiles);
      getEventsByRegionCurrent.mockResolvedValueOnce({
        data: {
          event: {
            eventId: 42,
            title: "Event title",
            event_type: "marathon",
            unit: { unit: "leo/need" },
            startDate: NOW - 10_000,
            aggregate_at: NOW + 10_000,
            assetbundleName: "event_asset"
          }
        }
      });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toEqual({
        region: REGION,
        label: "JP",
        event: {
          id: "42",
          title: "Event title",
          eventType: "marathon",
          unit: "leo/need",
          startAt: NOW - 10_000,
          endAt: NOW + 10_000,
          assetBundleName: "event_asset",
          bonusAttr: null,
          bannerGameCharacter: null
        },
        unitProfiles,
        error: null,
        noEventMessage: null
      });
    });

    it("falls back to direct event fields and returns a null summary when required fields are absent", async () => {
      getEventsByRegionCurrent.mockResolvedValueOnce({
        data: {
          id: "direct-event",
          name: "Direct event",
          unit: "mixed",
          start_at: NOW - 1_000,
          endAt: NOW + 1_000
        }
      });

      const directResult = await loadHomeRegionEventCard(homeRegionOptions);

      expect(directResult.event).toEqual({
        id: "direct-event",
        title: "Direct event",
        eventType: null,
        unit: "mixed",
        startAt: NOW - 1_000,
        endAt: NOW + 1_000,
        assetBundleName: null,
        bonusAttr: null,
        bannerGameCharacter: null
      });

      getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: "missing-title" } });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        event: null,
        error: null
      });
    });

    it("adds the bonus attribute and cover character from the event and bonus endpoints", async () => {
      getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 7, name: "Event" } });
      getEventsByRegionById.mockResolvedValueOnce({
        data: {
          id: 7,
          name: "Event",
          bannerGameCharacter: {
            gameCharacterId: 17,
            firstName: "Akiyama",
            givenName: "Mizuki",
            unit: "school_refusal",
            colorCode: "#DDAACC"
          }
        }
      });
      getEventsByRegionByIdBonuses.mockResolvedValueOnce({
        data: {
          eventDeckBonuses: [
            { gameCharacterId: 17, cardAttr: "cute", bonusRate: 50 },
            { gameCharacterId: 18, bonusRate: 25 },
            { cardAttr: "cute", bonusRate: 25 }
          ]
        }
      });

      const result = await loadHomeRegionEventCard(homeRegionOptions);

      expect(result.event).toMatchObject({
        id: "7",
        bonusAttr: "cute",
        bannerGameCharacter: {
          id: 17,
          firstName: "Akiyama",
          givenName: "Mizuki",
          unit: "school_refusal",
          colorCode: "#DDAACC"
        }
      });
      const request = {
        baseUrl: BASE_URL,
        path: { region: REGION, id: "7" },
        signal: expect.any(AbortSignal)
      };
      expect(getEventsByRegionById).toHaveBeenCalledWith(request);
      expect(getEventsByRegionByIdBonuses).toHaveBeenCalledWith(request);
    });

    it("omits only the stage extras when their requests fail", async () => {
      const event = { id: "7", title: "Event" };
      getEventsByRegionCurrent.mockResolvedValue({ data: { id: 7, name: "Event" } });

      getEventsByRegionById.mockRejectedValueOnce(new Error("event unavailable"));
      getEventsByRegionByIdBonuses.mockResolvedValueOnce({ error: { status: 503 } });
      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        event: { ...event, bonusAttr: null, bannerGameCharacter: null },
        error: null
      });

      getEventsByRegionById.mockResolvedValueOnce({ error: { status: 404 } });
      getEventsByRegionByIdBonuses.mockImplementationOnce(() => {
        throw new Error("bonuses unavailable");
      });
      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        event: { ...event, bonusAttr: null, bannerGameCharacter: null },
        error: null
      });
    });

    it("reports an incomplete card for failed or slow stage extras and missing unit names", async () => {
      const complete = () => {
        fetchUnitProfiles.mockResolvedValueOnce([{ unit: "street", unitName: "VBS" }]);
        toUnitProfileMap.mockReturnValueOnce({ street: "VBS" });
        getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 7, name: "Event" } });
      };
      const run = async () => {
        const onIncomplete = vi.fn();
        const card = loadHomeRegionEventCard({ ...homeRegionOptions, onIncomplete });
        await vi.advanceTimersByTimeAsync(STAGE_EXTRA_TIMEOUT_MS);
        await card;
        return onIncomplete;
      };

      complete();
      expect(await run()).not.toHaveBeenCalled();

      complete();
      getEventsByRegionById.mockRejectedValueOnce(new Error("event unavailable"));
      expect(await run()).toHaveBeenCalled();

      complete();
      getEventsByRegionByIdBonuses.mockResolvedValueOnce({ error: { status: 503 } });
      expect(await run()).toHaveBeenCalled();

      complete();
      getEventsByRegionById.mockReturnValueOnce(new Promise(() => {}));
      expect(await run()).toHaveBeenCalled();

      getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 7, name: "Event" } });
      expect(await run()).toHaveBeenCalled();
    });

    it("drops a stage extra that does not answer within its budget", async () => {
      getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: 7, name: "Event" } });
      getEventsByRegionById.mockReturnValueOnce(new Promise(() => {}));
      getEventsByRegionByIdBonuses.mockResolvedValueOnce({
        data: { eventDeckBonuses: [{ cardAttr: "happy" }] }
      });
      let settled = false;
      const card = loadHomeRegionEventCard(homeRegionOptions).then((result) => {
        settled = true;
        return result;
      });

      await vi.advanceTimersByTimeAsync(STAGE_EXTRA_TIMEOUT_MS - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      await expect(card).resolves.toMatchObject({
        event: { id: "7", bonusAttr: "happy", bannerGameCharacter: null },
        error: null
      });
      const [{ signal }] = getEventsByRegionById.mock.calls[0] as [{ signal: AbortSignal }];
      expect(signal.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("does not request stage extras without a current event", async () => {
      getEventsByRegionCurrent.mockResolvedValueOnce({ data: { id: "missing-title" } });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        event: null
      });
      expect(getEventsByRegionById).not.toHaveBeenCalled();
      expect(getEventsByRegionByIdBonuses).not.toHaveBeenCalled();
    });

    it("uses the unavailable message for an API error and the failed message for a rejected request", async () => {
      const unitProfiles = { unit: "Unit" };
      toUnitProfileMap.mockReturnValue(unitProfiles);
      getEventsByRegionCurrent.mockResolvedValueOnce({ error: { status: 503 } });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        event: null,
        unitProfiles,
        error: "homeEventDataUnavailable",
        noEventMessage: null
      });

      getEventsByRegionCurrent.mockRejectedValueOnce(new Error("event unavailable"));

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toEqual({
        region: REGION,
        label: "JP",
        event: null,
        unitProfiles: {},
        error: "homeEventDataRequestFailed",
        noEventMessage: null
      });
    });

    it("reports no running event, not an error, for a 404 EVENT_NOT_FOUND answer", async () => {
      const unitProfiles = { unit: "Unit" };
      toUnitProfileMap.mockReturnValue(unitProfiles);
      getEventsByRegionCurrent.mockResolvedValueOnce({
        error: { error: { code: "EVENT_NOT_FOUND", message: "current event not found" } },
        response: { status: 404 }
      });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toEqual({
        region: REGION,
        label: "JP",
        event: null,
        unitProfiles,
        error: null,
        noEventMessage: "homeEventNoneRunning"
      });
      expect(getEventsByRegionById).not.toHaveBeenCalled();
    });

    it("keeps the unavailable message for a 404 without the EVENT_NOT_FOUND code", async () => {
      getEventsByRegionCurrent.mockResolvedValueOnce({
        error: { error: { code: "NOT_FOUND" } },
        response: { status: 404 }
      });

      await expect(loadHomeRegionEventCard(homeRegionOptions)).resolves.toMatchObject({
        error: "homeEventDataUnavailable",
        noEventMessage: null
      });
    });
  });

  describe("event bonus attribute", () => {
    it("is the single distinct deck-bonus attribute", () => {
      expect(
        getEventBonusAttr({
          eventDeckBonuses: [{ cardAttr: "pure" }, { cardAttr: "pure" }, { cardAttr: "" }, {}]
        })
      ).toBe("pure");
    });

    it("is null for several distinct attributes, none, or a malformed payload", () => {
      expect(
        getEventBonusAttr({ eventDeckBonuses: [{ cardAttr: "cool" }, { cardAttr: "happy" }] })
      ).toBeNull();
      expect(getEventBonusAttr({ eventDeckBonuses: [{ gameCharacterId: 1 }] })).toBeNull();
      expect(getEventBonusAttr({ eventDeckBonuses: [] })).toBeNull();
      expect(getEventBonusAttr(null)).toBeNull();
    });
  });

  describe("news loading", () => {
    it("converts a rejected news load to an error result", async () => {
      loadGameNews.mockRejectedValueOnce(new Error("news unavailable"));

      await expect(loadHomeNews(REGION)).resolves.toEqual({ status: "error" });
    });
  });
});
