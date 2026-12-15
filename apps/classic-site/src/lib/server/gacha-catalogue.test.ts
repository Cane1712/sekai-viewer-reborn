import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({
  getGachasByRegionList: vi.fn(),
  loadCardIndex: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getGachasByRegionList: sources.getGachasByRegionList
}));
vi.mock("./master-db-raw", () => ({
  getRawMasterTableUrl: (region: string, table: string) =>
    `https://raw.test/${region}/${table}.json`,
  isRawMasterRegion: (region: string) => region !== "cn"
}));
vi.mock("./gacha-card-index", () => ({ loadCardIndex: sources.loadCardIndex }));
import { DEFAULT_GACHA_LIST_QUERY, type GachaListEntry } from "#classic/gacha-list-query.js";
import {
  buildGachaFacts,
  fetchGachaListPage,
  filterAndSortGachas,
  getGachaKind,
  loadGachaList,
  loadGachaPickupIndex,
  parsePickupIndex
} from "./gacha-catalogue";
import type { IndexedCard } from "./gacha-card-index";

const day = 86_400_000;
const now = Date.UTC(2025, 0, 10);
const gacha = (id: number, name: string, startAt: number, endAt: number): GachaListEntry => ({
  id,
  name,
  gachaType: "ceil",
  assetbundleName: `ab_gacha_${id}`,
  startAt,
  endAt
});
const gachas = [
  gacha(1, "Beta", now - 30 * day, now - 20 * day),
  gacha(2, "alpha", now - 2 * day, now + 2 * day),
  gacha(3, "Gamma", now + 5 * day, now + 9 * day),
  gacha(4, "Delta", now - 10 * day, now - 5 * day)
];
const card = (id: number, characterId: number, supplyType: string): IndexedCard => ({
  id,
  characterId,
  attr: "cool",
  rarityType: "rarity_4",
  supportUnit: "none",
  supplyType,
  releaseAt: 0,
  assetbundleName: null,
  prefix: null,
  initialSpecialTrainingStatus: null
});

describe("gacha catalogue", () => {
  it("reads only ids, types and pick-ups from the raw table", () => {
    const index = parsePickupIndex(
      JSON.stringify([
        { id: 1, gachaType: "ceil", gachaPickups: [{ cardId: 10 }], gachaDetails: [{ cardId: 1 }] },
        { id: 2, gachaType: "normal", gachaPickups: [] }
      ])
    );
    expect(index.get(1)).toEqual({ gachaType: "ceil", pickupCardIds: [10] });
    expect(index.get(2)).toEqual({ gachaType: "normal", pickupCardIds: [] });
  });

  it("names the gacha kind from its type and its pick-ups' supply", () => {
    expect(getGachaKind("ceil", ["normal", "colorful_festival_limited"])).toBe("colorful_festival");
    expect(getGachaKind("ceil", ["birthday"])).toBe("birthday");
    expect(getGachaKind("ceil", ["term_limited"])).toBe("limited");
    expect(getGachaKind("ceil", ["normal"])).toBe("permanent");
    expect(getGachaKind("normal", [])).toBe("other");
    expect(getGachaKind("gift", ["term_limited"])).toBe("gift");
    expect(getGachaKind("beginner", [])).toBe("beginner");
  });

  it("sorts, hides spoilers and puts ongoing gachas first", () => {
    const ids = (query = {}) =>
      filterAndSortGachas(
        gachas,
        { ...DEFAULT_GACHA_LIST_QUERY, ...query },
        {
          region: "jp",
          facts: null,
          now
        }
      ).map((entry) => entry.id);
    expect(ids()).toEqual([2, 4, 1]);
    expect(ids({ ongoingFirst: false, sortOrder: "asc" })).toEqual([1, 4, 2]);
    expect(ids({ spoiler: true, ongoingFirst: false })).toEqual([3, 2, 4, 1]);
    expect(ids({ sortBy: "name", sortOrder: "asc", ongoingFirst: false })).toEqual([2, 1, 4]);
    expect(ids({ name: "ta", ongoingFirst: false })).toEqual([4, 1]);
    // Reborn's "ongoing only" filter.
    expect(ids({ ongoingOnly: true })).toEqual([2]);
  });

  it("counts permanent gachas as ongoing, as their tiles and upstream's filter do", () => {
    // A permanent gacha ends far in the future (the game writes the year 2030 or later).
    const permanent = gacha(5, "Colorful Pass", now - 40 * day, Date.UTC(2030, 11, 31));
    const ids = (query = {}) =>
      filterAndSortGachas(
        [...gachas, permanent],
        { ...DEFAULT_GACHA_LIST_QUERY, ...query },
        { region: "jp", facts: null, now }
      ).map((entry) => entry.id);
    expect(ids({ ongoingOnly: true })).toEqual([2, 5]);
    expect(ids().slice(0, 2)).toEqual([2, 5]);
  });

  it("keeps gachas that start together in ascending id order in both directions", () => {
    const tied = [
      gacha(10, "B", now - 5 * day, now - 4 * day),
      gacha(2, "A", now - 5 * day, now - 4 * day),
      gacha(7, "C", now - 30 * day, now - 20 * day)
    ];
    const order = (sortOrder: "asc" | "desc") =>
      filterAndSortGachas(
        tied,
        { ...DEFAULT_GACHA_LIST_QUERY, sortBy: "startAt", sortOrder, ongoingFirst: false },
        { region: "jp", facts: null, now }
      ).map((entry) => entry.id);
    expect(order("desc")).toEqual([2, 10, 7]);
    expect(order("asc")).toEqual([7, 2, 10]);
  });

  it("filters by start date range, kind and pick-up character", () => {
    const facts = buildGachaFacts(
      new Map([
        [1, { gachaType: "ceil", pickupCardIds: [10] }],
        [2, { gachaType: "ceil", pickupCardIds: [11, 12] }],
        [4, { gachaType: "ceil", pickupCardIds: [] }]
      ]),
      new Map([
        [10, card(10, 1, "birthday")],
        [11, card(11, 21, "colorful_festival_limited")],
        [12, card(12, 5, "normal")]
      ])
    );
    const ids = (query = {}) =>
      filterAndSortGachas(
        gachas,
        { ...DEFAULT_GACHA_LIST_QUERY, ongoingFirst: false, ...query },
        { region: "jp", facts, now }
      ).map((entry) => entry.id);
    const from = new Date(now - 12 * day).toISOString().slice(0, 10);
    expect(ids({ startFrom: from })).toEqual([2, 4]);
    expect(ids({ kinds: ["birthday", "colorful_festival"] })).toEqual([2, 1]);
    expect(ids({ kinds: ["permanent"] })).toEqual([4]);
    expect(ids({ pickupCharacters: [5] })).toEqual([2]);
    expect(ids({ pickupCharacters: [1], kinds: ["colorful_festival"] })).toEqual([]);
  });

  it("starts the English list at the English server's launch, as classic does", () => {
    const old = gacha(9, "Old", Date.UTC(2021, 0, 1), Date.UTC(2021, 1, 1));
    const list = filterAndSortGachas([old, ...gachas], DEFAULT_GACHA_LIST_QUERY, {
      region: "en",
      facts: null,
      now
    });
    expect(list.map((entry) => entry.id)).not.toContain(9);
  });
});

describe("gacha catalogue edge cases", () => {
  it("skips raw rows without an id and pick-ups without a card", () => {
    const index = parsePickupIndex(
      JSON.stringify([
        { gachaType: "ceil" },
        null,
        { id: 3, gachaType: "", gachaPickups: [{ cardId: 1 }, {}, null] },
        { id: 4, gachaPickups: "none" }
      ])
    );
    expect([...index.entries()]).toEqual([
      [3, { gachaType: null, pickupCardIds: [1] }],
      [4, { gachaType: null, pickupCardIds: [] }]
    ]);
    expect(parsePickupIndex("{}").size).toBe(0);
  });

  it("names festival, collaboration and unit event gachas by their pick-ups", () => {
    expect(getGachaKind("ceil", ["bloom_festival_limited"])).toBe("bloom_festival");
    expect(getGachaKind("ceil", ["collaboration_limited"])).toBe("collaboration");
    expect(getGachaKind("ceil", ["unit_event_limited"])).toBe("unit_event");
  });

  it("skips pick-up cards the index does not know and supply-less cards", () => {
    const facts = buildGachaFacts(
      new Map([[1, { gachaType: "ceil", pickupCardIds: [10, 99] }]]),
      new Map([[10, { ...card(10, 3, "normal"), supplyType: null }]])
    );
    expect(facts.get(1)).toEqual({ kind: "permanent", pickupCharacters: [3] });
  });

  it("drops gachas after the end of the date range and those without facts", () => {
    const to = new Date(now - 12 * day).toISOString().slice(0, 10);
    const list = (
      query = {},
      facts: Map<number, { kind: "other"; pickupCharacters: number[] }> | null = null
    ) =>
      filterAndSortGachas(
        gachas,
        { ...DEFAULT_GACHA_LIST_QUERY, ongoingFirst: false, ...query },
        { region: "jp", facts, now }
      ).map((entry) => entry.id);
    expect(list({ startTo: to })).toEqual([1]);
    expect(list({ kinds: ["other"] })).toEqual([]);
    expect(
      list({ kinds: ["other"] }, new Map([[2, { kind: "other", pickupCharacters: [] }]]))
    ).toEqual([2]);
  });

  it("hides English gachas without an end time", () => {
    const undated = { ...gacha(8, "Undated", now - day, now), endAt: null };
    expect(
      filterAndSortGachas([undated], DEFAULT_GACHA_LIST_QUERY, { region: "en", facts: null, now })
    ).toEqual([]);
  });
});

describe("gacha catalogue sources", () => {
  const fetchMock = vi.fn();
  const row = (id: number, name: string) => ({
    id,
    name,
    gachaType: "ceil",
    assetbundleName: `ab_${id}`,
    startAt: now - 2 * day,
    endAt: now + 2 * day
  });

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    sources.getGachasByRegionList.mockReset();
    sources.loadCardIndex.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads every page of the list and skips rows without a name", async () => {
    sources.getGachasByRegionList
      .mockResolvedValueOnce({
        data: { items: [row(1, "One"), { id: 2 }], pagination: { total_pages: 2 } }
      })
      .mockResolvedValueOnce({ data: {} });
    expect(await loadGachaList("https://api.test", "jp", false)).toEqual([
      {
        id: 1,
        name: "One",
        gachaType: "ceil",
        assetbundleName: "ab_1",
        startAt: now - 2 * day,
        endAt: now + 2 * day
      }
    ]);
    expect(sources.getGachasByRegionList).toHaveBeenLastCalledWith({
      baseUrl: "https://api.test/api/v1",
      path: { region: "jp" },
      query: { page: 2, page_size: 100, spoiler: false, sort_by: "id", sort_order: "asc" }
    });
  });

  it("rejects when the list cannot be read", async () => {
    sources.getGachasByRegionList.mockResolvedValue({ error: "boom" });
    await expect(loadGachaList("https://api.test", "kr", true)).rejects.toThrow(
      "Failed to load gachas."
    );
  });

  it("reads the pick-up index from the raw table and answers null where there is none", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([{ id: 1, gachaType: "ceil", gachaPickups: [{ cardId: 5 }] }]))
    );
    const index = await loadGachaPickupIndex("tw");
    expect(index?.get(1)).toEqual({ gachaType: "ceil", pickupCardIds: [5] });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://raw.test/tw/gachas.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(await loadGachaPickupIndex("cn")).toBeNull();
  });

  it("answers no pick-up index when the raw table fails or cannot be fetched", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await loadGachaPickupIndex("en")).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await loadGachaPickupIndex("kr")).toBeNull();
  });

  it("pages the filtered list, with pick-up facts only when a filter needs them", async () => {
    // A region no other test has loaded, so neither cache answers.
    sources.getGachasByRegionList.mockResolvedValue({
      data: { items: [row(1, "One"), row(2, "Two")] }
    });
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([{ id: 2, gachaType: "ceil", gachaPickups: [{ cardId: 5 }] }]))
    );
    sources.loadCardIndex.mockResolvedValue(new Map([[5, card(5, 7, "birthday")]]));

    const all = await fetchGachaListPage("https://api.test", "test", DEFAULT_GACHA_LIST_QUERY);
    // Both start together, so they keep the ascending id order.
    expect(all.items.map((entry) => entry.id)).toEqual([1, 2]);
    expect(all.pagination).toEqual({ page: 1, pageSize: 24, total: 2, hasNext: false });
    expect(sources.loadCardIndex).not.toHaveBeenCalled();

    const picked = await fetchGachaListPage("https://api.test", "test", {
      ...DEFAULT_GACHA_LIST_QUERY,
      pickupCharacters: [7]
    });
    expect(picked.items.map((entry) => entry.id)).toEqual([2]);
    expect(sources.loadCardIndex).toHaveBeenCalledWith("https://api.test", "test", true);
  });

  it("rejects a pick-up filter when the pick-ups are not available", async () => {
    sources.getGachasByRegionList.mockResolvedValue({ data: { items: [row(1, "One")] } });
    sources.loadCardIndex.mockResolvedValue(new Map());
    await expect(
      fetchGachaListPage(
        "https://api.test",
        "cn",
        { ...DEFAULT_GACHA_LIST_QUERY, kinds: ["gift"] },
        2
      )
    ).rejects.toThrow("Gacha pick-ups are not available.");
  });
});
