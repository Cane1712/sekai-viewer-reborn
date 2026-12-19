import { MasterApiError, type Json, type MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { fetchCardMeta, fetchGachaPage, loadGacha } from "./gachas.js";

type Call = { path: string; params: Json | undefined };

/** A fake API answering by path; a missing path fails like a 404. */
const fakeApi = (answer: (path: string, params?: Json) => Json | undefined) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, params) => {
      calls.push({ path, params: params as Json | undefined });
      const body = answer(path, params as Json | undefined);
      return body ? Promise.resolve(body) : Promise.reject(new MasterApiError(path, 404, "x"));
    }
  };
  return { api, calls };
};

const NOW = 1_000_000;
const gacha = (id: number, startAt: number, endAt: number) => ({
  id,
  name: `Gacha ${id}`,
  gachaType: "normal",
  assetbundleName: `ab_${id}`,
  startAt,
  endAt
});

describe("fetchGachaPage", () => {
  const items = [
    gacha(1, NOW - 100, NOW + 100),
    gacha(2, NOW + 500, NOW + 900),
    gacha(3, NOW + 200, NOW + 900),
    gacha(4, NOW - 900, NOW - 100),
    { name: "no id" }
  ];

  it("lists upcoming gachas soonest first from the newest 100, spoilers included", async () => {
    const { api, calls } = fakeApi(() => ({ items }));
    const page = await fetchGachaPage(api, "jp", { status: "upcoming", page: 4 }, NOW);

    expect(calls).toEqual([
      {
        path: "gachas/jp/list",
        params: { page: 1, page_size: 100, spoiler: true, sort_by: "startAt", sort_order: "desc" }
      }
    ]);
    expect(page.items.map((item) => [item.id, item.status])).toEqual([
      [3, "upcoming"],
      [2, "upcoming"]
    ]);
    expect(page).toMatchObject({ total: 2, hasNext: false, page: 1 });
  });

  it("asks the API for ongoing gachas and keeps those that are", async () => {
    const { api, calls } = fakeApi(() => ({
      items,
      pagination: { total: 40, has_next: true, page: 2 }
    }));
    const page = await fetchGachaPage(api, "en", { status: "ongoing", page: 2, pageSize: 5 }, NOW);

    expect(calls[0]).toEqual({
      path: "gachas/en/list",
      params: { page: 2, page_size: 5, ongoing: true, sort_by: "startAt", sort_order: "desc" }
    });
    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page).toMatchObject({ total: 40, hasNext: true, page: 2 });
  });

  it("filters ended gachas per page and leaves ongoing out of the query", async () => {
    const { api, calls } = fakeApi(() => ({ items }));
    const page = await fetchGachaPage(api, "jp", { status: "ended" }, NOW);

    expect(calls[0]?.params).toMatchObject({ page: 1, page_size: 30, ongoing: undefined });
    expect(page.items.map((item) => item.id)).toEqual([4]);
    // no pagination in the body: the total is what was kept
    expect(page).toMatchObject({ total: 1, hasNext: false, page: 1 });
  });

  it("keeps every status without a filter, using the current time by default", async () => {
    const { api } = fakeApi(() => ({ items }));
    const page = await fetchGachaPage(api, "jp");

    expect(page.items.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(page.items.every((item) => item.status === "ended")).toBe(true);
  });
});

describe("fetchCardMeta", () => {
  it("reads cards in batches of 100 and skips a failed batch", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => index + 1);
    const { api, calls } = fakeApi((_path, params) =>
      String(params?.ids).startsWith("1,")
        ? { items: [{ id: 1, prefix: "One", attr: "cute", characterId: 3 }, { prefix: "none" }] }
        : undefined
    );
    const meta = await fetchCardMeta(api, "jp", ids);

    expect(calls.map((call) => call.path)).toEqual(["cards/jp/batch", "cards/jp/batch"]);
    expect(String(calls[0]?.params?.ids).split(",")).toHaveLength(100);
    expect(String(calls[1]?.params?.ids).split(",")).toHaveLength(50);
    expect([...meta.keys()]).toEqual([1]);
    expect(meta.get(1)).toMatchObject({ prefix: "One", attr: "cute", characterId: 3 });
  });

  it("makes no request without IDs", async () => {
    const { api, calls } = fakeApi(() => ({ items: [] }));
    expect((await fetchCardMeta(api, "jp", [])).size).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe("loadGacha", () => {
  const body = {
    ...gacha(10, 1_000, 5_000),
    gachaCeilItemId: 7,
    gachaInformation: { summary: "シールを300枚消費して…メンバーと交換" },
    gachaCardRarityRates: [
      { cardRarityType: "rarity_4", rate: 3 },
      { cardRarityType: "rarity_3", rate: 8.5 },
      { cardRarityType: "rarity_2", rate: 88.5 }
    ],
    gachaBehaviors: [
      {
        id: 1,
        gachaBehaviorType: "over_rarity_3_once",
        spinCount: 10,
        costResourceType: "jewel",
        costResourceQuantity: 3000
      },
      { id: 2, gachaBehaviorType: "normal", spinCount: 1, costResourceQuantity: 300 }
    ],
    gachaDetails: [
      { cardId: 100, weight: 1 },
      { cardId: 101, weight: 9 },
      { cardId: 102, weight: 90 }
    ],
    gachaPickups: [{ cardId: 100 }, { cardId: 200 }, { cardId: 300 }]
  };

  const cardItem = (id: number, rarity: string) => ({
    id,
    prefix: `Card ${id}`,
    attr: "cool",
    characterId: 5,
    assetbundleName: `res_${id}`,
    rarityType: rarity
  });

  const answers = (path: string): Json | undefined => {
    if (path === "gachas/jp/10") return body;
    if (path === "cards/jp/batch") {
      return {
        items: [
          cardItem(100, "rarity_4"),
          cardItem(101, "rarity_3"),
          cardItem(102, "rarity_2"),
          cardItem(200, "rarity_4")
        ]
      };
    }
    if (path === "cards/jp/100/detail") {
      return {
        card: { id: 100, cardSupply: { cardSupplyType: "colorful_festival_limited" } },
        events: [
          {
            eventId: 1,
            event: { id: 1, name: "Early", startAt: 100, aggregateAt: 500 }
          },
          {
            event: {
              id: 2,
              name: "During",
              assetbundleName: "ev2",
              startAt: 2_000,
              closedAt: 9_000
            }
          },
          { event: { name: "no id" } }
        ]
      };
    }
    return undefined; // card 200's detail fails: the pick-up is read without it
  };

  it("builds the pool, pick-ups, guarantee, exchange and the event running with the gacha", async () => {
    const { api, calls } = fakeApi(answers);
    const data = await loadGacha(api, "jp", 10);

    expect(calls.map((call) => call.path).sort()).toEqual([
      "cards/jp/100/detail",
      "cards/jp/200/detail",
      "cards/jp/300/detail",
      "cards/jp/batch",
      "gachas/jp/10"
    ]);
    const batch = calls.find((call) => call.path === "cards/jp/batch");
    expect(String(batch?.params?.ids).split(",").sort()).toEqual([
      "100",
      "101",
      "102",
      "200",
      "300"
    ]);

    expect(data.region).toBe("jp");
    expect(data.gacha).toEqual({
      id: 10,
      name: "Gacha 10",
      gachaType: "normal",
      assetBundleName: "ab_10",
      startAt: 1_000,
      endAt: 5_000
    });
    expect(data.kind).toBe("colorful_festival");
    expect(data.guarantee?.level).toBe(3);
    expect(data.crystalsPerPull).toBeGreaterThan(0);
    expect(data.exchange).toEqual({ cost: 300 });
    expect(data.event).toMatchObject({ id: 2, name: "During", assetBundleName: "ev2" });
    expect(data.event?.endAt).toBe(9_000);

    expect(data.pool.cards.map((card) => card.id).sort()).toEqual([100, 101, 102]);
    const pickupIds = data.pickups.map((card) => card.id);
    // 100 is in the pool, 200 only has card data, 300 is unknown and left out
    expect(pickupIds).toEqual([100, 200]);
    expect(data.pickups[0]?.chance).toBeGreaterThan(0);
    expect(data.pickups[1]?.chance).toBeNull();
  });

  it("has no guarantee, exchange or event for a plain gacha", async () => {
    const { api, calls } = fakeApi((path) =>
      path === "gachas/jp/11" ? { ...gacha(11, 1_000, 5_000), gachaType: "beginner" } : undefined
    );
    const data = await loadGacha(api, "jp", 11);

    expect(calls.map((call) => call.path)).toEqual(["gachas/jp/11"]);
    expect(data.guarantee).toBeNull();
    expect(data.exchange).toBeNull();
    expect(data.event).toBeNull();
    expect(data.pickups).toEqual([]);
    expect(data.pool.cards).toEqual([]);
  });

  it("accepts a pick-up event of an open-ended gacha and ignores events outside its run", async () => {
    const { api } = fakeApi((path) => {
      if (path === "gachas/jp/12") {
        return { id: 12, name: "Open", gachaPickups: [{ cardId: 100 }] };
      }
      if (path === "cards/jp/100/detail") {
        return {
          card: { id: 100 },
          events: [{ event: { id: 5, name: "E", startAt: 1, aggregateAt: 2 } }]
        };
      }
      return undefined;
    });
    const data = await loadGacha(api, "jp", 12);
    expect(data.event).toMatchObject({ id: 5, assetBundleName: null });
    expect(data.gacha.startAt).toBeNull();

    const ended = fakeApi((path) => {
      if (path === "gachas/jp/13")
        return { ...gacha(13, 10_000, 20_000), gachaPickups: [{ cardId: 100 }] };
      if (path === "cards/jp/100/detail") {
        return {
          card: { id: 100 },
          events: [
            { event: { id: 5, startAt: 1, aggregateAt: 2 } },
            { event: { id: 6, startAt: 30_000, aggregateAt: 40_000 } },
            { event: { id: 7, startAt: null, aggregateAt: 15_000 } }
          ]
        };
      }
      return undefined;
    });
    expect((await loadGacha(ended.api, "jp", 13)).event).toBeNull();
  });

  it("only reads the details of the first six pick-ups", async () => {
    const { api, calls } = fakeApi((path) =>
      path === "gachas/jp/14"
        ? {
            ...gacha(14, 1, 2),
            gachaPickups: Array.from({ length: 8 }, (_, index) => ({ cardId: 500 + index }))
          }
        : undefined
    );
    await loadGacha(api, "jp", 14);
    expect(calls.filter((call) => call.path.endsWith("/detail"))).toHaveLength(6);
  });

  it("is a 404 for a gacha without an ID", async () => {
    const { api } = fakeApi(() => ({ name: "nothing" }));
    await expect(loadGacha(api, "jp", 99)).rejects.toMatchObject({ status: 404 });
  });
});
