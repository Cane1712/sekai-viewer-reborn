import { describe, expect, it } from "vitest";
import { localDataKeys } from "#lib/local/local-data.js";
import {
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
      oshi: { value: [], updatedAt: 5 },
      favoriteCards: { value: [2], updatedAt: 6 },
      [SETTINGS_KEY]: { value: { neo_clock: "12h" }, updatedAt: 8 }
    });
  });

  it("reads nothing from a missing or foreign document", () => {
    expect(parseSyncDoc(null, allowed)).toEqual({});
    expect(
      parseSyncDoc({ format: "other", keys: { oshi: { value: [1], updatedAt: 1 } } }, allowed)
    ).toEqual({});
  });

  it("round-trips what toSyncDoc writes", () => {
    const entries = { oshi: { value: [3], updatedAt: 9 } };
    expect(parseSyncDoc(toSyncDoc(entries), allowed)).toEqual(entries);
  });
});

describe("reconcile", () => {
  it("takes the newer side per key and pushes when this device is ahead", () => {
    const plan = reconcile(
      {
        oshi: { value: [1], updatedAt: 10 },
        favoriteCards: { value: [], updatedAt: 30 },
        compare: { value: [5], updatedAt: 0 }
      },
      {
        oshi: { value: [2], updatedAt: 20 },
        favoriteCards: { value: [7], updatedAt: 25 },
        [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 3 }
      }
    );
    expect(plan.apply).toEqual({
      oshi: { value: [2], updatedAt: 20 },
      [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 3 }
    });
    expect(plan.push).toBe(true);
    expect(plan.doc.keys).toEqual({
      oshi: { value: [2], updatedAt: 20 },
      favoriteCards: { value: [], updatedAt: 30 },
      [SETTINGS_KEY]: { value: { neo_clock: "24h" }, updatedAt: 3 }
    });
  });

  it("changes nothing and writes nothing when both sides agree", () => {
    const same = { oshi: { value: [1], updatedAt: 10 } };
    expect(reconcile(same, same)).toEqual({ apply: {}, doc: toSyncDoc(same), push: false });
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
    expect(plan.doc.keys).toEqual(plan.apply);
  });

  it("starts an empty account from this device", () => {
    const plan = firstLink({ favoriteSongs: { value: [8], updatedAt: 1 } }, {}, 2);
    expect(plan.apply.favoriteSongs).toEqual({ value: [8], updatedAt: 2 });
    expect(plan.apply[SETTINGS_KEY]).toEqual({ value: {}, updatedAt: 2 });
    expect(localDataKeys.every((key) => plan.doc.keys[key])).toBe(true);
  });
});
