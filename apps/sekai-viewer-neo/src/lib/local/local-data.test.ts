import { describe, expect, it } from "vitest";
import {
  backupFileName,
  backupSettings,
  clearKey,
  emptyAccount,
  emptyLocalData,
  type LocalData,
  nextClearMark,
  isBackup,
  mergeAccount,
  mergeBackup,
  parseStored,
  pushViewed,
  toBackup,
  toggle,
  toggleCompare
} from "./local-data.js";

/** One account read as `parseStored("accounts")` reads it. */
const acc = (raw: unknown) => parseStored("accounts", { jp: raw }).jp ?? emptyAccount();

const withAccounts = (accounts: LocalData["accounts"]): LocalData => ({
  ...emptyLocalData(),
  accounts
});

describe("local data", () => {
  it("toggles lists and keeps three cards to compare", () => {
    expect(toggle([1, 2], 2)).toEqual([1]);
    expect(toggle([1], 3)).toEqual([1, 3]);
    expect(toggleCompare([1, 2, 3], 4)).toEqual([2, 3, 4]);
  });

  it("keeps the newest viewed item once", () => {
    const a = { kind: "card" as const, href: "/card/jp/1", title: "A", at: 1 };
    const b = { kind: "card" as const, href: "/card/jp/2", title: "B", at: 2 };
    expect(pushViewed([a, b], { ...a, at: 3 }).map((item) => item.href)).toEqual([
      "/card/jp/1",
      "/card/jp/2"
    ]);
  });

  it("falls back on malformed stored values", () => {
    expect(parseStored("oshi", ["x"])).toEqual([]);
    expect(parseStored("oshi", [3, 4])).toEqual([3, 4]);
    expect(parseStored("lastFind", "x")).toBeNull();
    expect(parseStored("reading", [])).toEqual({});
  });

  it("merges a backup without overwriting", () => {
    const current = {
      ...emptyLocalData(),
      oshi: [20],
      accounts: { jp: { ...emptyAccount(), owned: [1] } },
      reading: { a: { line: 5, total: 9, read: false, at: 2 } }
    };
    const backup = toBackup(
      {
        ...emptyLocalData(),
        oshi: [18, 20],
        accounts: { jp: { ...emptyAccount(), owned: [2] } },
        reading: {
          a: { line: 1, total: 9, read: false, at: 1 },
          b: { line: 9, total: 9, read: true, at: 1 }
        }
      },
      {},
      0
    );
    const merged = mergeBackup(current, backup);
    expect(merged.oshi).toEqual([20, 18]);
    expect(merged.accounts.jp?.owned).toEqual([1, 2]);
    expect(merged.reading.a.line).toBe(5);
    expect(merged.reading.b.read).toBe(true);
    expect(mergeBackup(current, "nonsense")).toBe(current);
  });

  it("keeps the later views and search, and the furthest reading, of a backup", () => {
    const page = (id: number, at: number) => ({
      kind: "card" as const,
      href: `/card/jp/${id}`,
      title: String(id),
      at
    });
    const find = (query: string, at: number) => ({ query, label: query, at });
    const current = {
      ...emptyLocalData(),
      viewed: [page(1, 5), page(2, 1)],
      lastFind: find("old", 1),
      reading: { a: { line: 2, total: 9, read: false, at: 8 } }
    };
    const merged = mergeBackup(current, {
      viewed: [page(2, 9), page(3, 3)],
      lastFind: find("new", 2),
      reading: { a: { line: 9, total: 9, read: true, at: 3 } }
    });
    expect(merged.viewed).toEqual([page(2, 9), page(1, 5), page(3, 3)]);
    expect(merged.lastFind?.query).toBe("new");
    expect(merged.reading.a).toEqual({ line: 9, total: 9, read: true, at: 8 });
    expect(mergeBackup(current, { lastFind: find("older", 0) }).lastFind?.query).toBe("old");
    expect(mergeBackup(current, {}).lastFind?.query).toBe("old");
  });

  it("recognizes backup files and reads their settings", () => {
    const backup = toBackup(emptyLocalData(), { neo_speed: "fast" }, 0);
    expect(isBackup(JSON.parse(JSON.stringify(backup)))).toBe(true);
    expect(isBackup({ oshi: [1] })).toBe(false);
    expect(isBackup(null)).toBe(false);
    expect(backupSettings(backup)).toEqual({ neo_speed: "fast" });
    expect(backupSettings({ settings: { neo_speed: 3 } })).toEqual({});
  });

  it("names a backup by the visitor's date", () => {
    expect(backupFileName(new Date(2026, 11, 5, 23, 59).getTime())).toBe(
      "sekai-viewer-neo-backup-2026-12-05.json"
    );
  });
});

describe("backup safety", () => {
  it("keeps the cards already in compare when a backup adds more", () => {
    const current = { ...emptyLocalData(), compare: [1, 2, 3] };
    expect(mergeBackup(current, { compare: [4] }).compare).toEqual([1, 2, 3]);
    expect(
      mergeBackup({ ...emptyLocalData(), compare: [1] }, { compare: [4, 5, 6] }).compare
    ).toEqual([1, 4, 5]);
  });

  it("drops malformed entries instead of keeping them", () => {
    const merged = mergeBackup(emptyLocalData(), {
      viewed: [
        { kind: "card", href: "javascript:alert(1)", title: "x", at: 1 },
        { kind: "card", href: "//evil.example/x", title: "x", at: 1 },
        { kind: "card", href: "/card/jp/1", title: "ok", at: 2 }
      ],
      reading: { "event/1/1": null, "event/1/2": { line: 3, total: 10, read: false, at: 5 } },
      accounts: { jp: { ownedAddedAt: { "1": "x", "2": 7 } } },
      planner: { "jp-1": 4 }
    });
    expect(merged.viewed.map((item) => item.href)).toEqual(["/card/jp/1"]);
    expect(Object.keys(merged.reading)).toEqual(["event/1/2"]);
    expect(merged.accounts.jp?.ownedAddedAt).toEqual({ "2": 7 });
    expect(merged.planner).toEqual({});
  });

  it("keeps only well-formed card details, clears and crystals", () => {
    const detail = {
      level: 60,
      trained: true,
      masterRank: 2,
      skillLevel: 3,
      sideStories: 1,
      updatedAt: 5
    };
    expect(
      acc({ cardDetails: { "12": detail, "13": { ...detail, masterRank: 6 }, x: detail } })
        .cardDetails
    ).toEqual({ "12": detail });
    expect(
      acc({
        clears: {
          "1/master": { mark: 3, updatedAt: 1 },
          "1/append": { mark: 4, updatedAt: 1 },
          "../x": { mark: 1, updatedAt: 1 }
        }
      }).clears
    ).toEqual({ "1/master": { mark: 3, updatedAt: 1 } });
    expect(acc({ crystals: 1200 }).crystals).toBe(1200);
    expect(acc({ crystals: -1 }).crystals).toBeNull();
    expect(acc({ wanted: [3, "4"] }).wanted).toEqual([]);
    expect(acc("junk")).toEqual(emptyAccount());
  });

  it("cycles clear marks and names their keys", () => {
    expect([null, 1, 2, 3].map((mark) => nextClearMark(mark as 1 | 2 | 3 | null))).toEqual([
      1,
      2,
      3,
      null
    ]);
    expect(clearKey(74, "master")).toBe("74/master");
  });

  it("merges dated records by their time, newest first", () => {
    const current = withAccounts({
      jp: {
        ...emptyAccount(),
        clears: {
          "1/hard": { mark: 1 as const, updatedAt: 10 },
          "2/hard": { mark: 3 as const, updatedAt: 10 }
        },
        crystals: 300
      }
    });
    const merged = mergeBackup(current, {
      accounts: {
        jp: {
          clears: { "1/hard": { mark: 3, updatedAt: 20 }, "2/hard": { mark: 1, updatedAt: 5 } },
          wanted: [9],
          crystals: 9000
        }
      }
    }).accounts.jp;
    expect(merged?.clears).toEqual({
      "1/hard": { mark: 3, updatedAt: 20 },
      "2/hard": { mark: 3, updatedAt: 10 }
    });
    expect(merged?.wanted).toEqual([9]);
    expect(merged?.crystals).toBe(300);
  });
});

describe("accounts per server", () => {
  const detail = (updatedAt: number) => ({
    level: 60,
    trained: true,
    masterRank: 0,
    skillLevel: 1,
    sideStories: 0,
    updatedAt
  });

  it("keeps the servers it knows and the entries that are well formed", () => {
    const parsed = parseStored("accounts", {
      jp: { owned: [1, 2], crystals: 50, cardDetails: { "3": detail(1), x: detail(1) } },
      en: { owned: ["x"], wanted: [4] },
      mars: { owned: [9] },
      tw: "junk",
      kr: null,
      cn: []
    });
    expect(Object.keys(parsed).sort()).toEqual(["en", "jp"]);
    expect(parsed.jp).toEqual({
      ...emptyAccount(),
      owned: [1, 2],
      crystals: 50,
      cardDetails: { "3": detail(1) }
    });
    expect(parsed.en).toEqual({ ...emptyAccount(), wanted: [4] });
    expect(parseStored("accounts", "junk")).toEqual({});
    expect(parseStored("accounts", [])).toEqual({});
  });

  it("joins two accounts: lists merged, the newer record and the crystals here kept", () => {
    const here = {
      ...emptyAccount(),
      owned: [1],
      ownedAddedAt: { "1": 5 },
      cardDetails: { "7": detail(10) },
      crystals: null
    };
    const other = {
      ...emptyAccount(),
      owned: [1, 2],
      ownedAddedAt: { "1": 9, "2": 9 },
      cardDetails: { "7": detail(20), "8": detail(1) },
      crystals: 70
    };
    expect(mergeAccount(here, other)).toEqual({
      ...emptyAccount(),
      owned: [1, 2],
      ownedAddedAt: { "1": 5, "2": 9 },
      cardDetails: { "7": detail(20), "8": detail(1) },
      crystals: 70
    });
  });

  it("merges a backup's accounts per server", () => {
    const current = withAccounts({
      jp: { ...emptyAccount(), owned: [1], crystals: 300, cardDetails: { "5": detail(30) } }
    });
    const backup = toBackup(
      withAccounts({
        jp: {
          ...emptyAccount(),
          owned: [2],
          crystals: 9000,
          cardDetails: { "5": detail(10), "6": detail(10) }
        },
        tw: { ...emptyAccount(), wanted: [4] }
      }),
      {},
      0
    );
    expect(backup.version).toBe(1);
    const merged = mergeBackup(current, JSON.parse(JSON.stringify(backup)));
    expect(merged.accounts.jp?.owned).toEqual([1, 2]);
    expect(merged.accounts.jp?.crystals).toBe(300);
    expect(merged.accounts.jp?.cardDetails).toEqual({ "5": detail(30), "6": detail(10) });
    expect(merged.accounts.tw?.wanted).toEqual([4]);
    // Nothing was in the backup's top level, so the server given gets nothing.
    expect(merged.accounts.en).toBeUndefined();
  });
});
