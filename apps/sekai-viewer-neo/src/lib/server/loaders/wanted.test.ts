import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { loadWantedGachas } from "./wanted.js";

type Call = [string, Query | undefined];

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T00:00:00Z");

const listItem = (id: number, startAt: number | null, endAt: number | null) => ({
  id,
  name: `Gacha ${id}`,
  gachaType: "normal",
  startAt,
  endAt
});

const rates = [
  { cardRarityType: "rarity_4", lotteryType: "normal", rate: 3 },
  { cardRarityType: "rarity_3", lotteryType: "normal", rate: 8.5 },
  { cardRarityType: "rarity_2", lotteryType: "normal", rate: 88.5 }
];

const detail = (id: number, cards: [number, number][], extra: Record<string, unknown> = {}) => ({
  ...listItem(id, NOW - DAY, NOW + 5 * DAY),
  assetbundleName: `ab_gacha_${id}`,
  gachaCardRarityRates: rates,
  gachaDetails: cards.map(([cardId, weight]) => ({ cardId, weight })),
  gachaBehaviors: [],
  gachaPickups: [],
  ...extra
});

const cardMeta: Record<number, string> = {
  100: "rarity_4",
  101: "rarity_4",
  102: "rarity_3",
  103: "rarity_2"
};

type Setup = {
  list: unknown[];
  details: Record<number, unknown>;
};

const fakeApi = ({ list, details }: Setup) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      if (path === "gachas/jp/list") return Promise.resolve({ items: list });
      if (path === "cards/jp/batch") {
        const ids = String(query?.ids).split(",").map(Number);
        return Promise.resolve({
          items: ids
            .filter((id) => cardMeta[id] !== undefined)
            .map((id) => ({
              id,
              prefix: `Card ${id}`,
              cardRarity: { cardRarityType: cardMeta[id] }
            }))
        });
      }
      const match = /^gachas\/jp\/(\d+)$/.exec(path);
      const body = match ? details[Number(match[1])] : undefined;
      return body
        ? Promise.resolve(body as never)
        : Promise.reject(new MasterApiError(path, 404, "Not found"));
    }
  };
  return { api, calls };
};

describe("loadWantedGachas", () => {
  it("asks nothing when no card is wanted", async () => {
    const { api, calls } = fakeApi({ list: [], details: {} });
    expect(await loadWantedGachas(api, "jp", [], NOW)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("lists the running gachas holding a wanted card, likeliest first", async () => {
    const { api, calls } = fakeApi({
      list: [
        listItem(1, NOW - DAY, NOW + 5 * DAY),
        listItem(2, NOW - DAY, NOW + 5 * DAY),
        listItem(3, NOW - DAY, NOW + 5 * DAY)
      ],
      details: {
        // Card 100 holds a third of the ★4 weight here and half in gacha 2.
        1: detail(1, [
          [100, 1],
          [101, 2],
          [102, 1]
        ]),
        2: detail(
          2,
          [
            [100, 1],
            [101, 1]
          ],
          { gachaPickups: [{ cardId: 100 }] }
        ),
        // No wanted card in the pool.
        3: detail(3, [[101, 1]])
      }
    });
    const result = await loadWantedGachas(api, "jp", [100], NOW);

    expect(calls[0]).toEqual([
      "gachas/jp/list",
      { page: 1, page_size: 30, ongoing: true, sort_by: "startAt", sort_order: "desc" }
    ]);
    expect(result.map((gacha) => gacha.id)).toEqual([2, 1]);
    expect(result[0]).toMatchObject({
      id: 2,
      name: "Gacha 2",
      assetBundleName: "ab_gacha_2",
      endAt: NOW + 5 * DAY,
      crystalsPerPull: null,
      exchangeCost: null,
      guarantee: null
    });
    expect(result[0]?.cards).toEqual([
      {
        id: 100,
        weight: 1,
        rarity: "rarity_4",
        pickup: true,
        chance: expect.closeTo(0.015),
        guaranteedChance: expect.closeTo(0.015)
      }
    ]);
    expect(result[1]?.cards[0]).toMatchObject({ id: 100, pickup: false });
    expect(result[1]?.cards[0]?.chance).toBeCloseTo(0.01);
  });

  it("reports the crystal price, the exchange cost and the ten-pull guarantee", async () => {
    const { api } = fakeApi({
      list: [listItem(1, NOW - DAY, NOW + 5 * DAY), listItem(2, NOW - DAY, NOW + 5 * DAY)],
      details: {
        1: detail(1, [[100, 1]], {
          gachaCeilItemId: 9,
          gachaInformation: {
            summary: "ガチャシールを300枚消費して、ピックアップメンバーと交換できます"
          },
          gachaBehaviors: [
            {
              id: 1,
              gachaBehaviorType: "over_rarity_3_once",
              costResourceType: "jewel",
              costResourceQuantity: 3000,
              spinCount: 10
            }
          ]
        }),
        // A ceil item the summary does not describe has no known exchange cost.
        2: detail(2, [[102, 1]], { gachaCeilItemId: 9 })
      }
    });
    const [second, first] = await loadWantedGachas(api, "jp", [100, 102], NOW);

    // The sole ★3 card of gacha 2 is likelier than the ★4 card of gacha 1, so gacha 2 comes first.
    expect(first).toMatchObject({ id: 1, crystalsPerPull: 300, exchangeCost: 300 });
    expect(first?.guarantee?.level).toBe(3);
    // Below ★3 a pull is ★2 (88.5 %); a ★3 guarantee leaves the ★4 card's chance as it is.
    expect(first?.guarantee?.below).toBeCloseTo(0.885);
    expect(first?.cards[0]).toMatchObject({
      chance: expect.closeTo(0.03),
      guaranteedChance: expect.closeTo(0.03)
    });
    expect(second).toMatchObject({ id: 2, exchangeCost: null, guarantee: null });
  });

  it("leaves out permanent, long, undated and unreadable gachas", async () => {
    const { api, calls } = fakeApi({
      list: [
        listItem(1, NOW - DAY, Date.parse("2099-12-31T00:00:00Z")),
        listItem(2, NOW - 100 * DAY, NOW + DAY),
        listItem(3, NOW - DAY, null),
        listItem(4, NOW - DAY, NOW + 2 * DAY),
        listItem(5, NOW - DAY, NOW + 2 * DAY),
        listItem(6, NOW - DAY, NOW + 2 * DAY)
      ],
      details: {
        // 4 cannot be read (404); 5's cards are unknown to the card batch; 6 is a body without ID.
        5: detail(5, [[999, 1]]),
        6: {}
      }
    });
    expect(await loadWantedGachas(api, "jp", [100, 999], NOW)).toEqual([]);

    const detailsAsked = calls
      .map(([path]) => path)
      .filter((path) => /^gachas\/jp\/\d+$/.test(path))
      .sort();
    expect(detailsAsked).toEqual(["gachas/jp/4", "gachas/jp/5", "gachas/jp/6"]);
  });

  it("ignores gachas that are not running at the given time", async () => {
    const { api, calls } = fakeApi({
      list: [listItem(1, NOW + DAY, NOW + 3 * DAY), listItem(2, NOW - 3 * DAY, NOW - DAY)],
      details: { 1: detail(1, [[100, 1]]), 2: detail(2, [[100, 1]]) }
    });
    expect(await loadWantedGachas(api, "jp", [100], NOW)).toEqual([]);
    expect(calls.map(([path]) => path)).toEqual(["gachas/jp/list"]);
  });
});
