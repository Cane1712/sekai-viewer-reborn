import { describe, expect, it } from "vitest";
import { localDataKeys } from "#lib/local/local-data.js";
import {
  NewerDocument,
  SYNC_VERSION,
  SETTINGS_KEY,
  SYNC_FORMAT,
  firstLink,
  parseSettings,
  parseSyncDoc,
  reconcile,
  syncKeys,
  toSyncDoc
} from "./sync-doc.js";

const allowed = ["neo_clock", "neo_played_regions"];

describe("parseSettings", () => {
  it("keeps string values of allowed keys only", () => {
    expect(
      parseSettings({ neo_clock: "24h", neo_played_regions: 3, neo_theme: "dark" }, allowed)
    ).toEqual({ neo_clock: "24h" });
    expect(parseSettings(["x"], allowed)).toEqual({});
  });
});

describe("parseSyncDoc", () => {
  it("reads known keys with good stamps, checking their values", () => {
    const doc = {
      format: SYNC_FORMAT,
      version: 1,
      id: "copy",
      keys: {
        oshi: { value: [1, "x"], updatedAt: 5 },
        favoriteCards: { value: [2], updatedAt: 6 },
        compare: { value: [3], updatedAt: -1 },
        reading: { value: {}, updatedAt: Number.POSITIVE_INFINITY },
        viewed: { value: [], updatedAt: "7" },
        planner: "junk",
        mystery: { value: 1, updatedAt: 1 },
        [SETTINGS_KEY]: { value: { neo_clock: "12h", neo_theme: "x" }, updatedAt: 8 }
      }
    };
    expect(parseSyncDoc(doc, allowed)).toEqual({
      id: "copy",
      entries: {
        oshi: { value: [], updatedAt: 5 },
        favoriteCards: { value: [2], updatedAt: 6 },
        [SETTINGS_KEY]: { value: { neo_clock: "12h" }, updatedAt: 8 }
      }
    });
    expect(parseSyncDoc({ ...doc, id: 7 }, allowed).id).toBeNull();
    expect(parseSyncDoc({ ...doc, id: "" }, allowed).id).toBeNull();
  });

  it("reads nothing from a missing or foreign document", () => {
    expect(parseSyncDoc(null, allowed)).toEqual({ id: null, entries: {} });
    expect(
      parseSyncDoc(
        { format: "other", id: "x", keys: { oshi: { value: [1], updatedAt: 1 } } },
        allowed
      )
    ).toEqual({ id: null, entries: {} });
  });

  it("refuses a document of a later version", () => {
    const later = { ...toSyncDoc("copy", {}), version: SYNC_VERSION + 1 };
    expect(() => parseSyncDoc(later, allowed)).toThrow(NewerDocument);
  });

  it("round-trips what toSyncDoc writes", () => {
    const entries = { oshi: { value: [3], updatedAt: 9 } };
    expect(parseSyncDoc(toSyncDoc("copy", entries), allowed)).toEqual({ id: "copy", entries });
  });
});

describe("reconcile", () => {
  it("keeps a key the account's document lacks: an older version wrote it", () => {
    const here = { planner: { value: { a: 1 }, updatedAt: 5 } };
    const plan = reconcile(here, here, {});
    expect(plan.apply).toEqual({});
    expect(plan.entries).toEqual(here);
    expect(plan.push).toBe(true);
  });

  it("joins what each side changed and says what to take and whether to write", () => {
    const base = {
      oshi: { value: [1], updatedAt: 5 },
      favoriteCards: { value: [7], updatedAt: 5 },
      favoriteSongs: { value: [4], updatedAt: 5 }
    };
    const plan = reconcile(
      base,
      {
        oshi: { value: [1, 2], updatedAt: 30 },
        favoriteCards: { value: [], updatedAt: 10 },
        favoriteSongs: { value: [4], updatedAt: 5 },
        compare: { value: [], updatedAt: 0 }
      },
      {
        oshi: { value: [1, 3], updatedAt: 20 },
        favoriteCards: { value: [7], updatedAt: 5 },
        favoriteSongs: { value: [4, 9], updatedAt: 25 },
        [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 3 }
      }
    );
    expect(plan.apply).toEqual({
      oshi: { value: [1, 2, 3], updatedAt: 31 },
      favoriteSongs: { value: [4, 9], updatedAt: 25 },
      [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 3 }
    });
    expect(plan.entries).toEqual({
      ...plan.apply,
      favoriteCards: { value: [], updatedAt: 10 }
    });
    expect(plan.push).toBe(true);
  });

  it("only takes what the account has when nothing changed here", () => {
    const base = { oshi: { value: [1], updatedAt: 50 } };
    const plan = reconcile(base, base, { oshi: { value: [2], updatedAt: 20 } });
    // A stamp past this device's own, so other tabs see that the value is another one.
    expect(plan.apply).toEqual({ oshi: { value: [2], updatedAt: 51 } });
    expect(plan.push).toBe(false);
  });

  it("changes nothing and writes nothing when both sides agree", () => {
    const same = { oshi: { value: [1], updatedAt: 10 } };
    expect(reconcile(same, same, same)).toEqual({ apply: {}, entries: same, push: false });
    // Both made the same change, and the stamps differ.
    const plan = reconcile({}, same, { oshi: { value: [1], updatedAt: 12 } });
    expect(plan).toMatchObject({ apply: {}, push: false });
  });

  it("joins settings one by one, the newer change of one winning", () => {
    const settings = (value: Record<string, string>, updatedAt: number) => ({
      [SETTINGS_KEY]: { value, updatedAt }
    });
    const plan = reconcile(
      settings({ neo_clock: "24h", neo_date_format: "iso" }, 1),
      settings({ neo_clock: "12h", neo_date_format: "iso", neo_time_zone: "jst" }, 9),
      settings({ neo_clock: "auto", neo_played_regions: "jp" }, 8)
    );
    expect(plan.entries[SETTINGS_KEY]?.value).toEqual({
      neo_clock: "12h",
      neo_time_zone: "jst",
      neo_played_regions: "jp"
    });
  });
});

describe("firstLink", () => {
  it("joins both sides without losing anything and stamps all of it now", () => {
    const plan = firstLink(
      {
        oshi: { value: [1, 2], updatedAt: 5 },
        accounts: { value: { jp: { owned: [10], crystals: 100 } }, updatedAt: 5 },
        [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 5 }
      },
      {
        oshi: { value: [2, 3], updatedAt: 9 },
        accounts: {
          value: { jp: { owned: [11], crystals: 5 }, en: { wanted: [4] } },
          updatedAt: 9
        },
        lastFind: { value: { query: "q", label: "l", at: 1 }, updatedAt: 9 },
        [SETTINGS_KEY]: { value: { neo_clock: "12h", neo_played_regions: "jp" }, updatedAt: 9 }
      },
      777
    );
    expect(plan.push).toBe(true);
    expect(Object.keys(plan.apply).sort()).toEqual([...syncKeys].sort());
    expect(Object.values(plan.apply).every((entry) => entry?.updatedAt === 777)).toBe(true);
    expect(plan.apply.oshi?.value).toEqual([1, 2, 3]);
    expect(plan.apply.accounts?.value).toMatchObject({
      jp: { owned: [10, 11], crystals: 100 },
      en: { wanted: [4] }
    });
    expect(plan.apply.lastFind?.value).toEqual({ query: "q", label: "l", at: 1 });
    expect(plan.apply[SETTINGS_KEY]?.value).toEqual({
      neo_clock: "24h",
      neo_played_regions: "jp"
    });
    expect(plan.entries).toEqual(plan.apply);
  });

  it("starts an empty account from this device", () => {
    const plan = firstLink({ favoriteSongs: { value: [8], updatedAt: 1 } }, {}, 2);
    expect(plan.apply.favoriteSongs).toEqual({ value: [8], updatedAt: 2 });
    expect(plan.apply[SETTINGS_KEY]).toEqual({ value: {}, updatedAt: 2 });
    expect(localDataKeys.every((key) => plan.entries[key])).toBe(true);
  });
});
