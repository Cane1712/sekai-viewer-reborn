import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { fetchAllCards, loadBirthdays, loadCompareCards, loadSongTitles, parseIds } from "./me.js";

type Call = [string, Query | undefined];

const notFound = (path: string) => Promise.reject(new MasterApiError(path, 404, "Not found"));

const card = (id: number, rarity = "rarity_4") => ({
  id,
  prefix: `Card ${id}`,
  characterId: 21,
  attr: "cute",
  cardRarity: { cardRarityType: rarity },
  releaseAt: 1_000
});

describe("parseIds", () => {
  it("keeps positive whole IDs once, up to the limit", () => {
    expect(parseIds("3,1,3,x,-2,0,1.5,7", 10)).toEqual([3, 1, 7]);
    expect(parseIds("1,2,3,4", 3)).toEqual([1, 2, 3]);
    expect(parseIds(null, 3)).toEqual([]);
    expect(parseIds("", 3)).toEqual([]);
  });
});

describe("fetchAllCards", () => {
  it("reads the first page, then the rest at once, in ID order without repeats", async () => {
    const calls: Call[] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        const page = Number(query?.page);
        const items = page === 1 ? [card(1), card(2)] : page === 2 ? [card(2), card(3)] : [card(4)];
        return Promise.resolve({ items, pagination: { page, total: 250, has_next: page < 3 } });
      }
    };
    const cards = await fetchAllCards(api, "jp");

    expect(cards.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(calls.map(([path, query]) => [path, query?.page])).toEqual([
      ["cards/jp/list", 1],
      ["cards/jp/list", 2],
      ["cards/jp/list", 3]
    ]);
    expect(calls[0]?.[1]).toMatchObject({
      page_size: 100,
      sort_by: "id",
      sort_order: "asc",
      spoiler: true
    });
  });

  it("asks only once when everything fits one page", async () => {
    const calls: Call[] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve({ items: [card(9)], pagination: { page: 1, total: 1 } });
      }
    };
    expect((await fetchAllCards(api, "en")).map((item) => item.id)).toEqual([9]);
    expect(calls).toHaveLength(1);

    const empty: MasterApi = { get: () => Promise.resolve({ items: [] }) };
    expect(await fetchAllCards(empty, "en")).toEqual([]);
  });
});

describe("loadCompareCards", () => {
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
  const episodes = [{ id: 1, power1BonusFixed: 1, power2BonusFixed: 2, power3BonusFixed: 3 }];

  it("adds training and episode bonuses to the top level of each card", async () => {
    const paths: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        paths.push(path);
        const id = Number(/cards\/jp\/(\d+)\/detail/.exec(path)?.[1]);
        if (id === 1) return Promise.resolve({ card: card(1, "rarity_4"), params, episodes });
        if (id === 2) return Promise.resolve({ card: card(2, "rarity_2"), params, episodes });
        // Card 3's detail is not a card, card 4 has no parameters, others are unknown.
        if (id === 3) return Promise.resolve({ card: {} });
        if (id === 4) return Promise.resolve({ card: card(4) });
        return notFound(path);
      }
    };
    const cards = await loadCompareCards(api, "jp", [1, 2, 3, 4, 5]);

    expect(paths).toHaveLength(5);
    expect(cards.map((item) => item.id)).toEqual([1, 2, 4]);
    // ★4 can be trained: 1000 + 10 + 1, 2000 + 20 + 2, 3000 + 30 + 3.
    expect(cards[0]?.max).toEqual({
      level: 60,
      performance: 1_011,
      technique: 2_022,
      stamina: 3_033,
      total: 6_066
    });
    // ★2 has no trained art: only the episode bonus counts.
    expect(cards[1]?.max).toMatchObject({ performance: 1_001, technique: 2_002, stamina: 3_003 });
    expect(cards[2]?.max).toBeNull();
    expect(cards[0]).toMatchObject({ prefix: "Card 1", rarity: "rarity_4", attr: "cute" });
  });

  it("asks nothing for no cards", async () => {
    const api: MasterApi = { get: () => Promise.reject(new Error("unexpected")) };
    expect(await loadCompareCards(api, "jp", [])).toEqual([]);
  });
});

describe("loadSongTitles", () => {
  const music = (id: number) => ({ id, title: `Song ${id}`, publishedAt: id * 1_000 });

  it("reads a few songs one by one and leaves out missing or untitled ones", async () => {
    const paths: string[] = [];
    const api: MasterApi = {
      get: (path) => {
        paths.push(path);
        if (path === "musics/jp/1") return Promise.resolve({ id: 1, title: "One" });
        if (path === "musics/jp/2") return Promise.resolve({ id: 2 });
        return notFound(path);
      }
    };
    expect(await loadSongTitles(api, "jp", [1, 2, 3])).toEqual([{ id: 1, title: "One" }]);
    expect(paths).toEqual(["musics/jp/1", "musics/jp/2", "musics/jp/3"]);
    expect(await loadSongTitles(api, "jp", [])).toEqual([]);
  });

  it("reads the whole song list for many songs and keeps the wanted ones", async () => {
    const calls: Call[] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        const page = Number(query?.page);
        return Promise.resolve({
          items: page === 1 ? [music(1), music(2), music(3)] : [music(4), music(5)],
          pagination: { page, total: 5, has_next: page === 1 }
        });
      }
    };
    const ids = [1, 3, 5, 6, 7, 8, 9, 10, 11];
    expect(await loadSongTitles(api, "tw", ids)).toEqual([
      { id: 1, title: "Song 1" },
      { id: 3, title: "Song 3" },
      { id: 5, title: "Song 5" }
    ]);
    expect(calls.map(([path, query]) => [path, query?.page_size])).toEqual([
      ["musics/tw/list", 100],
      ["musics/tw/list", 100]
    ]);
  });
});

describe("loadBirthdays", () => {
  it("maps each character to the month and day of their birthday", async () => {
    const calls: Call[] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve({
          items: [
            { characterId: 21, birthday: "8月31日" },
            { characterId: 1, birthday: "August 11" },
            { characterId: 2, birthday: "unknown" },
            { characterId: 3 },
            { birthday: "1月1日" }
          ]
        });
      }
    };
    expect(await loadBirthdays(api, "en")).toEqual({
      21: { month: 8, day: 31 },
      1: { month: 8, day: 11 }
    });
    expect(calls).toEqual([["characterProfiles/en/list", { page_size: 50 }]]);
  });
});
