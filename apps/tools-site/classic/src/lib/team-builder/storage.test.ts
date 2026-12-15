import { describe, expect, it } from "vitest";
import {
  browserLocalStorage,
  createLocalTeamStorage,
  LOCAL_TEAMS_KEY,
  readSavedTeam
} from "./storage.js";
import type { SavedTeam } from "./types.js";

const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value)
  };
};

const team = (ids: number[], power = 100): SavedTeam => ({
  teamCards: ids,
  teamCardsStates: ids.map((cardId) => ({
    cardId,
    level: 50,
    masterRank: 0,
    skillLevel: 1,
    story1Unlock: true,
    story2Unlock: true,
    trainable: true,
    trained: true
  })),
  teamTotalPower: power
});

describe("local team storage", () => {
  it("fails a change when there is no storage, and lists nothing", async () => {
    const storage = createLocalTeamStorage(null);
    expect(await storage.load()).toEqual([]);
    await expect(storage.save(team([1]))).rejects.toThrow();
    await expect(storage.importText(JSON.stringify(team([1])))).rejects.toThrow();
  });

  it("treats storage the browser refuses to open as none", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get: () => {
        throw new DOMException("Blocked", "SecurityError");
      }
    });
    try {
      expect(browserLocalStorage()).toBeNull();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it("saves, replaces, renames and removes entries under classic's key", async () => {
    const area = memory();
    const storage = createLocalTeamStorage(area);
    expect(await storage.load()).toEqual([]);
    await storage.save(team([1, 2]));
    await storage.save(team([3]));
    expect(JSON.parse(area.values.get(LOCAL_TEAMS_KEY) ?? "[]")).toHaveLength(2);

    let teams = await storage.rename(0, "  Event team  ");
    expect(teams[0].name).toBe("Event team");
    teams = await storage.replace(0, team([4, 5, 6], 300));
    expect(teams[0]).toMatchObject({
      name: "Event team",
      teamCards: [4, 5, 6],
      teamTotalPower: 300
    });
    teams = await storage.rename(0, "");
    expect(teams[0].name).toBeUndefined();
    teams = await storage.remove(1);
    expect(teams.map((entry) => entry.teamCards)).toEqual([[4, 5, 6]]);
    await expect(storage.remove(5)).rejects.toThrow();
  });

  it("exports JSON text and imports one entry or a list", async () => {
    const source = createLocalTeamStorage(memory());
    await source.save(team([1]));
    await source.save(team([2]));
    const text = await source.exportText();

    const target = createLocalTeamStorage(memory());
    expect(await target.importText(text)).toHaveLength(2);
    expect(await target.importText(JSON.stringify(team([7])))).toHaveLength(3);
    await expect(target.importText("not json")).rejects.toThrow();
    await expect(target.importText("[]")).rejects.toThrow();
  });

  it("ignores broken stored data and invalid entries", async () => {
    const area = memory();
    area.setItem(LOCAL_TEAMS_KEY, "{broken");
    const storage = createLocalTeamStorage(area);
    expect(await storage.load()).toEqual([]);
    await expect(storage.save({ ...team([1]), teamCards: [2] })).rejects.toThrow();
    expect(readSavedTeam(team([1, 2, 3, 4, 5, 6]))).toBeNull();
    expect(readSavedTeam({ ...team([1, 1]) })).toBeNull();
    // Entries from older versions keep their missing fields missing, for the migration.
    const legacy = readSavedTeam({
      teamCards: [1],
      teamCardsStates: [{ cardId: 1, level: 30, masterRank: 0, skillLevel: 1 }],
      teamTotalPower: 5
    });
    expect(legacy?.teamCardsStates[0]).not.toHaveProperty("story1Unlock");
  });
});
