import { describe, expect, it } from "vitest";
import {
  MAX_VIEWED,
  emptyAccount,
  type AccountData,
  type CardDetail,
  type LocalData,
  type Viewed
} from "#lib/local/local-data.js";
import { mergeKey, same } from "./sync-merge.js";

const merge = <K extends keyof LocalData>(
  key: K,
  base: unknown,
  here: unknown,
  there: unknown,
  hereNewer = true
): LocalData[K] => mergeKey(key, { base, here, there, hereNewer });

const detail = (level: number, updatedAt: number): CardDetail => ({
  level,
  trained: true,
  masterRank: 0,
  skillLevel: 1,
  sideStories: 0,
  updatedAt
});
const jp = (fields: Partial<AccountData>) => ({ jp: { ...emptyAccount(), ...fields } });
const page = (id: number, at: number): Viewed => ({
  kind: "card",
  href: `/card/jp/${id}`,
  title: String(id),
  at
});

describe("same", () => {
  it("compares JSON values whatever the order of their keys", () => {
    expect(same({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
    expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(same({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(same({ a: 1 }, { b: 1 })).toBe(false);
    expect(same([1, 2], [2, 1])).toBe(false);
    expect(same([1], [1, 2])).toBe(false);
    expect(same([], {})).toBe(false);
    expect(same(null, {})).toBe(false);
  });
});

describe("lists", () => {
  it("keep what both sides added and drop what either took out", () => {
    expect(merge("favoriteCards", [1, 2, 3], [1, 3, 4], [1, 2, 5])).toEqual([1, 4, 5]);
    expect(merge("favoriteCards", [1, 2, 3], [1, 3, 4], [1, 2, 5], false)).toEqual([1, 5, 4]);
    expect(merge("reminders", undefined, ["a"], ["b"])).toEqual(["a", "b"]);
  });

  it("keep the order of the side that changed", () => {
    expect(merge("oshi", [1, 2, 3], [3, 1, 2], [1, 2, 3], false)).toEqual([3, 1, 2]);
    expect(merge("oshi", [1, 2, 3], [1, 2, 3], [2, 3, 1])).toEqual([2, 3, 1]);
  });

  it("clear when one side cleared and the other did not change", () => {
    expect(merge("favoriteSongs", [1, 2], [], [1, 2], false)).toEqual([]);
  });

  it("compare three cards at most", () => {
    expect(merge("compare", [1], [1, 2, 3], [1, 4])).toEqual([2, 3, 4]);
  });
});

describe("records", () => {
  it("join entry by entry, the newer of one both changed", () => {
    const base = jp({ cardDetails: { 1: detail(1, 1), 2: detail(1, 1), 3: detail(1, 1) } });
    const here = jp({
      cardDetails: { 1: detail(5, 10), 2: detail(1, 1), 3: detail(2, 8), 4: detail(1, 3) }
    });
    const there = jp({ cardDetails: { 1: detail(4, 9), 3: detail(3, 9) } });
    // hereNewer does not decide: the entries carry their own time.
    expect(merge("accounts", base, here, there, false).jp?.cardDetails).toEqual({
      1: detail(5, 10),
      3: detail(3, 9),
      4: detail(1, 3)
    });
  });

  it("keep the furthest line and a finished story, whichever was opened last", () => {
    const read = (line: number, done: boolean, at: number, total = 100) => ({
      line,
      total,
      read: done,
      at
    });
    const both = (here: unknown, there: unknown) =>
      merge("reading", {}, { a: here }, { a: there }).a;
    expect(both(read(2, false, 20), read(99, true, 10))).toEqual(read(99, true, 20));
    expect(both(read(99, true, 10), read(2, false, 20))).toEqual(read(99, true, 20));
    // Another length: the lines of the two do not compare, the later one stays.
    expect(both(read(2, false, 20, 50), read(80, false, 10))).toEqual(read(2, false, 20, 50));
    expect(both({ ...read(2, false, 20) }, { ...read(5, false, 10), title: "One" })).toEqual({
      ...read(5, false, 20),
      title: "One"
    });
    // Removed on one side, read on on the other.
    const base = { a: read(1, false, 1) };
    expect(merge("reading", base, {}, { a: read(3, false, 5) })).toEqual({ a: read(3, false, 5) });
    expect(merge("reading", base, {}, base)).toEqual({});
  });

  it("without a time of their own go by the newer side", () => {
    const input = (target: number) => ({ current: 0, target, objective: "plays", mode: "solo" });
    const base = { e1: input(1) };
    expect(merge("planner", base, { e1: input(2) }, { e1: input(3) }, true)).toEqual({
      e1: input(2)
    });
    expect(merge("planner", base, { e1: input(2) }, { e1: input(3) }, false)).toEqual({
      e1: input(3)
    });
  });

  it("keep the later of two last searches", () => {
    const find = (query: string, at: number) => ({ query, label: query, at });
    expect(merge("lastFind", null, find("a", 1), find("b", 2))).toEqual(find("b", 2));
    expect(merge("lastFind", find("a", 1), null, find("a", 1))).toBeNull();
  });
});

describe("history", () => {
  it("joins both sides by page, newest first, within its limit", () => {
    const merged = merge("viewed", [page(1, 1)], [page(2, 5), page(1, 1)], [page(1, 9)]);
    expect(merged).toEqual([page(1, 9), page(2, 5)]);
    const many = (from: number) =>
      Array.from({ length: MAX_VIEWED }, (_, index) => page(from + index, from + index)).reverse();
    const full = merge("viewed", [], many(1), many(100));
    expect(full).toEqual(many(100));
  });
});

describe("game accounts", () => {
  it("keep cards marked on two devices", () => {
    const merged = merge(
      "accounts",
      jp({ owned: [1, 2] }),
      jp({ owned: [1, 2, 3] }),
      jp({ owned: [2, 4] }),
      false
    );
    expect(merged.jp?.owned).toEqual([2, 4, 3]);
  });

  it("join details, clear marks, wanted cards and crystals on their own", () => {
    const merged = merge(
      "accounts",
      jp({ cardDetails: { 1: detail(10, 1), 2: detail(10, 1) }, crystals: 100, wanted: [8] }),
      jp({
        cardDetails: { 1: detail(20, 5) },
        clears: { "1/master": { mark: 1, updatedAt: 6 } },
        crystals: 100,
        wanted: []
      }),
      jp({
        cardDetails: { 1: detail(30, 4), 2: detail(11, 3) },
        clears: { "1/master": { mark: 3, updatedAt: 7 }, "2/easy": { mark: 1, updatedAt: 1 } },
        crystals: 40,
        wanted: [8, 9]
      })
    );
    expect(merged.jp).toEqual({
      ...emptyAccount(),
      // The first was changed on both sides (newer kept), the second removed here, changed there.
      cardDetails: { 1: detail(20, 5), 2: detail(11, 3) },
      clears: { "1/master": { mark: 3, updatedAt: 7 }, "2/easy": { mark: 1, updatedAt: 1 } },
      crystals: 40,
      wanted: [9]
    });
  });

  it("goes by the newer side for crystals both changed", () => {
    const sides = [jp({ crystals: 1 }), jp({ crystals: 2 }), jp({ crystals: 3 })] as const;
    expect(merge("accounts", ...sides, true).jp?.crystals).toBe(2);
    expect(merge("accounts", ...sides, false).jp?.crystals).toBe(3);
  });

  it("take a server only one side has, and lose one that was cleared", () => {
    const en = { en: { ...emptyAccount(), owned: [5] } };
    expect(merge("accounts", {}, jp({ owned: [1] }), en)).toEqual({ ...jp({ owned: [1] }), ...en });
    expect(merge("accounts", en, {}, en)).toEqual({});
    expect(merge("accounts", jp({}), jp({}), jp({}))).toEqual(jp({}));
  });
});
