import { MasterApiError, type Json, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  fetchCardGachaPage,
  fetchCardPage,
  fetchMasterRankBonuses,
  loadCardDetail,
  loadCardOwnInfo,
  loadCardEvents,
  toCardListItem,
  toCardGachas
} from "./cards.js";

/** A fake API answering `events/<region>/<id>` from `events`; a missing ID fails like a 404. */
const fakeApi = (events: Record<number, Json>) => {
  const paths: string[] = [];
  const api: MasterApi = {
    get: (path) => {
      paths.push(path);
      const event = events[Number(path.split("/").at(-1))];
      return event
        ? Promise.resolve(event)
        : Promise.reject(new MasterApiError(path, 404, "Not found"));
    }
  };
  return { api, paths };
};

const summary = (id: number, startAt: number) => ({
  id,
  name: `Event ${id}`,
  eventType: "marathon",
  assetbundleName: `event_${id}`,
  startAt,
  aggregateAt: startAt + 10,
  closedAt: startAt + 20
});

describe("loadCardEvents", () => {
  it("reads each event once for its unit and virtual live, newest first", async () => {
    const { api, paths } = fakeApi({
      143: {
        ...summary(143, 2_000),
        unit: "idol",
        virtualLive: {
          id: 326,
          name: "After live",
          virtualLiveType: "normal",
          assetbundleName: "vlentrance_00326",
          startAt: 2_000,
          endAt: 2_020
        }
      },
      90: { ...summary(90, 1_000), unit: "none" }
    });
    const result = await loadCardEvents(api, "jp", [
      { eventId: 90, event: summary(90, 1_000) },
      { eventId: 143, event: summary(143, 2_000) },
      { eventId: 143, event: summary(143, 2_000) }
    ]);

    expect(paths).toEqual(["events/jp/90", "events/jp/143"]);
    expect(result.events.map((event) => [event.id, event.unit])).toEqual([
      [143, "idol"],
      [90, "none"]
    ]);
    expect(result.virtualLives).toEqual([
      {
        id: 326,
        name: "After live",
        type: "normal",
        assetBundleName: "vlentrance_00326",
        startAt: 2_000,
        endAt: 2_020
      }
    ]);
  });

  it("keeps the detail's summary when the event cannot be read", async () => {
    const { api } = fakeApi({});
    const result = await loadCardEvents(api, "en", [{ eventId: 7, event: summary(7, 500) }]);

    expect(result.events).toEqual([
      {
        id: 7,
        name: "Event 7",
        eventType: "marathon",
        unit: null,
        assetBundleName: "event_7",
        startAt: 500,
        aggregateAt: 510,
        closedAt: 520,
        bannerCharacterId: null
      }
    ]);
    expect(result.virtualLives).toEqual([]);
  });

  it("asks nothing for a card without events", async () => {
    const { api, paths } = fakeApi({});
    expect(await loadCardEvents(api, "jp", undefined)).toEqual({ events: [], virtualLives: [] });
    expect(paths).toEqual([]);
  });
});

describe("toCardGachas", () => {
  it("lists the detail's gachas newest first", () => {
    expect(
      toCardGachas([
        { id: 577, name: "Me and my diva", assetbundleName: "ab_gacha_577", startAt: 1_000 },
        { id: 686, name: "Rerun", assetbundleName: "ab_gacha_686", startAt: 3_000 },
        { id: 647, name: "New Year", assetbundleName: "ab_gacha_647", startAt: 2_000 },
        { name: "No ID" }
      ])
    ).toEqual([
      { id: 686, name: "Rerun", startAt: 3_000 },
      { id: 647, name: "New Year", startAt: 2_000 },
      { id: 577, name: "Me and my diva", startAt: 1_000 }
    ]);
  });
});

describe("fetchCardGachaPage", () => {
  it("lists every gacha holding the card, newest first, without its pick-ups", async () => {
    const calls: [string, unknown][] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve({
          items: [
            { id: 900, name: "Colorful Pass", startAt: 3_000 },
            { id: 686, name: "Rerun", startAt: 2_000 },
            { id: 650, name: "Select", startAt: 1_000 }
          ],
          pagination: { page: 2, total: 30, has_next: true }
        });
      }
    };
    expect(await fetchCardGachaPage(api, "tw", 120, 2, [686, 577])).toEqual({
      items: [
        { id: 900, name: "Colorful Pass", startAt: 3_000 },
        { id: 650, name: "Select", startAt: 1_000 }
      ],
      total: 28,
      hasNext: true,
      page: 2
    });
    expect(calls).toEqual([
      [
        "gachas/tw/list",
        { card_id: "120", page: 2, page_size: 10, sort_by: "startAt", sort_order: "desc" }
      ]
    ]);
  });
});

describe("fetchMasterRankBonuses", () => {
  it("lists a rarity's master rank bonuses in rank order", async () => {
    const asked: string[] = [];
    const lesson = (rarity: string, rank: number, bonus: number) => ({
      cardRarityType: rarity,
      masterRank: rank,
      power1BonusFixed: bonus,
      power2BonusFixed: bonus + 1,
      power3BonusFixed: bonus + 2
    });
    const api: MasterApi = {
      get: (path) => {
        asked.push(path);
        return Promise.resolve({
          items: [
            lesson("rarity_4", 2, 200),
            lesson("rarity_3", 1, 150),
            lesson("rarity_4", 1, 100)
          ]
        });
      }
    };
    expect(await fetchMasterRankBonuses(api, "tw", "rarity_4")).toEqual([
      { performance: 100, technique: 101, stamina: 102 },
      { performance: 200, technique: 201, stamina: 202 }
    ]);
    expect(asked).toEqual(["masterLessons/tw/list"]);
    expect(await fetchMasterRankBonuses(api, "tw", null)).toEqual([]);
    expect(asked).toHaveLength(1);
  });
});

const cardBody = (id: number, extra: Json = {}): Json => ({
  id,
  prefix: `Card ${id}`,
  characterId: 21,
  attr: "cute",
  cardRarity: { cardRarityType: "rarity_4" },
  supportUnit: "idol",
  initialSpecialTrainingStatus: "done",
  releaseAt: 1_000,
  skill: { descriptionSpriteName: "score_up" },
  ...extra
});

describe("fetchCardPage", () => {
  const answer = {
    items: [cardBody(1), { prefix: "no id" }, cardBody(2)],
    pagination: { page: 3, total: 90, has_next: true }
  };

  it("passes every filter and sort of the query to the API", async () => {
    const calls: [string, Query | undefined][] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve(answer);
      }
    };
    const page = await fetchCardPage(api, "kr", {
      page: 3,
      pageSize: 20,
      character: [21, 5],
      attr: ["cute", "cool"],
      rarity: ["rarity_4"],
      unit: ["idol"],
      skill: ["score_up"],
      name: "wonder",
      sortBy: "id",
      sortOrder: "asc",
      spoiler: true
    });

    expect(calls).toEqual([
      [
        "cards/kr/list",
        {
          page: 3,
          page_size: 20,
          character: "21,5",
          attr: "cute,cool",
          rarity: "rarity_4",
          unit: "idol",
          skill: "score_up",
          name: "wonder",
          spoiler: true,
          sort_by: "id",
          sort_order: "asc"
        }
      ]
    ]);
    expect(page).toMatchObject({ total: 90, hasNext: true, page: 3 });
    expect(page.items.map((item) => item.id)).toEqual([1, 2]);
    expect(page.items[0]).toEqual({
      id: 1,
      prefix: "Card 1",
      assetBundleName: null,
      attr: "cute",
      rarity: "rarity_4",
      initialTrained: true,
      characterId: 21,
      releaseAt: 1_000,
      skillKind: "score_up",
      supportUnit: "idol"
    });
  });

  it("defaults to the newest sixty cards and leaves empty filters out", async () => {
    const calls: [string, Query | undefined][] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve({ items: [] });
      }
    };
    const page = await fetchCardPage(api, "jp", { character: [], name: "" });

    expect(calls[0]?.[1]).toEqual({
      page: 1,
      page_size: 60,
      character: undefined,
      attr: undefined,
      rarity: undefined,
      unit: undefined,
      skill: undefined,
      name: undefined,
      spoiler: undefined,
      sort_by: "releaseAt",
      sort_order: "desc"
    });
    expect(page).toEqual({ items: [], total: 0, hasNext: false, page: 1 });
    await fetchCardPage(api, "jp");
    expect(calls).toHaveLength(2);
  });
});

describe("toCardListItem", () => {
  it("has no skill kind for a card without a skill", () => {
    const item = toCardListItem({
      id: 1,
      prefix: "",
      assetBundleName: null,
      attr: null,
      rarity: null,
      maxLevel: null,
      character: null,
      characterId: null,
      supportUnit: null,
      supplyType: null,
      initialTrained: false,
      releaseAt: null,
      flavorText: null,
      gachaPhrase: null,
      skill: null
    });
    expect(item.skillKind).toBeNull();
  });
});

describe("loadCardDetail", () => {
  const params = {
    cardParameters: [
      { cardLevel: 1, cardParameterType: "param1", power: 100 },
      { cardLevel: 1, cardParameterType: "param2", power: 200 },
      { cardLevel: 1, cardParameterType: "param3", power: 300 },
      { cardLevel: 60, cardParameterType: "param1", power: 1_000 },
      { cardLevel: 60, cardParameterType: "param2", power: 2_000 },
      { cardLevel: 60, cardParameterType: "param3", power: 3_000 }
    ],
    specialTrainingPower1BonusFixed: 10,
    specialTrainingPower2BonusFixed: 20,
    specialTrainingPower3BonusFixed: 30
  };
  const episodes = [
    { id: 1, title: "Part 1", power1BonusFixed: 1, power2BonusFixed: 2, power3BonusFixed: 3 },
    { id: 2, title: "Part 2", power1BonusFixed: 1, power2BonusFixed: 2, power3BonusFixed: 3 }
  ];

  const fakeCardApi = (detail: unknown, failing: string[] = []) => {
    const paths: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        paths.push(path);
        if (failing.includes(path)) {
          return Promise.reject(new MasterApiError(path, 503, "down"));
        }
        if (path === "cards/jp/120/detail") return Promise.resolve(detail as Json);
        if (path === "gachas/jp/list") {
          return Promise.resolve({
            items: [
              { id: 686, name: "Rerun", startAt: 2_000 },
              { id: 900, name: "Other", startAt: 3_000 }
            ],
            pagination: { page: 1, total: 2, has_next: false }
          });
        }
        if (path === "masterLessons/jp/list") {
          return Promise.resolve({
            items: [
              {
                cardRarityType: "rarity_4",
                masterRank: 1,
                power1BonusFixed: 5,
                power2BonusFixed: 6,
                power3BonusFixed: 7
              }
            ]
          });
        }
        return Promise.reject(new MasterApiError(path, 404, "Not found"));
      }
    };
    return { api, paths };
  };

  it("adds the training and side story bonuses to the top level's power", async () => {
    const { api, paths } = fakeCardApi({
      card: cardBody(120),
      params,
      episodes,
      gachas: [{ id: 686, name: "Rerun", startAt: 2_000 }],
      events: [{ eventId: 7, event: summary(7, 500) }]
    });
    const data = await loadCardDetail(api, "jp", 120);

    expect(data.region).toBe("jp");
    expect(data.card.id).toBe(120);
    expect(data.powers.map((power) => power.level)).toEqual([1, 60]);
    expect(data.trainingBonus).toEqual({ performance: 10, technique: 20, stamina: 30 });
    expect(data.episodes.map((episode) => episode.id)).toEqual([1, 2]);
    // 1000 + 10 training + 2 episodes of 1, and so on.
    expect(data.max).toEqual({
      level: 60,
      performance: 1_012,
      technique: 2_024,
      stamina: 3_036,
      total: 6_072
    });
    expect(data.masterRankBonuses).toEqual([{ performance: 5, technique: 6, stamina: 7 }]);
    expect(data.gachas).toEqual([{ id: 686, name: "Rerun", startAt: 2_000 }]);
    // The pick-up gacha is not repeated under "Also in".
    expect(data.otherGachas).toEqual({
      items: [{ id: 900, name: "Other", startAt: 3_000 }],
      total: 1,
      hasNext: false,
      page: 1
    });
    // The event's own record is unknown to the API, so the detail's summary stays.
    expect(data.events.map((event) => event.id)).toEqual([7]);
    expect(data.virtualLives).toEqual([]);
    expect(paths).toContain("events/jp/7");
  });

  it("has no training bonus for a card that cannot be trained and no max without powers", async () => {
    const { api } = fakeCardApi({
      card: cardBody(120, { cardRarity: { cardRarityType: "rarity_2" } }),
      params: { ...params, cardParameters: [] }
    });
    const data = await loadCardDetail(api, "jp", 120);

    expect(data.trainingBonus).toBeNull();
    expect(data.max).toBeNull();
    expect(data.episodes).toEqual([]);
    expect(data.gachas).toEqual([]);
    expect(data.events).toEqual([]);
    // The API lists master ranks of ★4 only, so a ★2 card has none.
    expect(data.masterRankBonuses).toEqual([]);
  });

  it("sums only the side stories for a card that cannot be trained", async () => {
    const { api } = fakeCardApi({
      card: cardBody(120, { cardRarity: { cardRarityType: "rarity_2" } }),
      params,
      episodes
    });
    expect((await loadCardDetail(api, "jp", 120)).max).toMatchObject({
      performance: 1_002,
      technique: 2_004,
      stamina: 3_006
    });
  });

  it("still shows the card when the gacha list and master ranks cannot be read", async () => {
    const { api } = fakeCardApi({ card: cardBody(120), params, episodes }, [
      "gachas/jp/list",
      "masterLessons/jp/list"
    ]);
    const data = await loadCardDetail(api, "jp", 120);
    expect(data.otherGachas).toBeNull();
    expect(data.masterRankBonuses).toEqual([]);
    expect(data.card.id).toBe(120);
  });

  it("answers 404 for a body without a card", async () => {
    const { api } = fakeCardApi({ card: {} });
    await expect(loadCardDetail(api, "jp", 120)).rejects.toMatchObject({ status: 404 });
  });
});

describe("loadCardOwnInfo", () => {
  const detailApi = (detail: unknown): MasterApi => ({
    get: (path) =>
      path === "cards/jp/120/detail"
        ? Promise.resolve(detail as Json)
        : Promise.reject(new MasterApiError(path, 404, "Not found"))
  });

  it("gives the list look, the copy's range and the side stories in order", async () => {
    const info = await loadCardOwnInfo(
      detailApi({
        card: cardBody(120, {
          cardRarity: { cardRarityType: "rarity_4", maxLevel: 50, maxSkillLevel: 4 }
        }),
        params: {
          cardParameters: [
            { cardLevel: 1, cardParameterType: "param1", power: 1 },
            { cardLevel: 60, cardParameterType: "param1", power: 2 }
          ]
        },
        episodes: [
          { id: 8, cardEpisodePartType: "second_part" },
          { id: 7, cardEpisodePartType: "first_part" }
        ]
      }),
      "jp",
      120
    );
    expect(info.card).toMatchObject({ id: 120, prefix: "Card 120", rarity: "rarity_4" });
    expect(info.range).toEqual({ top: 60, trainable: true, skillTop: 4, stories: 2 });
    expect(info.stories).toEqual([
      { id: 7, part: "first_part" },
      { id: 8, part: "second_part" }
    ]);
  });

  it("answers 404 for a body without a card", async () => {
    await expect(loadCardOwnInfo(detailApi({ card: {} }), "jp", 120)).rejects.toMatchObject({
      status: 404
    });
  });
});
