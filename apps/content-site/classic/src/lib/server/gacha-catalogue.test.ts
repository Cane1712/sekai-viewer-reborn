import { describe, expect, it } from "vitest";
import { DEFAULT_GACHA_LIST_QUERY, type GachaListEntry } from "#classic/gacha-list-query.js";
import {
  buildGachaFacts,
  filterAndSortGachas,
  getGachaKind,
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
