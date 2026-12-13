import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  aggregateGameCharactersByRegion: vi.fn(),
  aggregateGameCharacterUnitsByRegion: vi.fn(),
  fetchUnitProfiles: vi.fn()
}));
vi.mock("#lib/server/character-pages.js", () => ({
  aggregateGameCharactersByRegion: mocks.aggregateGameCharactersByRegion,
  aggregateGameCharacterUnitsByRegion: mocks.aggregateGameCharacterUnitsByRegion
}));
vi.mock("#lib/server/unit-profiles.js", () => ({ fetchUnitProfiles: mocks.fetchUnitProfiles }));

import { fetchMissionCharacterOptions } from "./mission-characters";

describe("fetchMissionCharacterOptions", () => {
  beforeEach(() => {
    mocks.aggregateGameCharactersByRegion.mockResolvedValue({
      data: { items: [{ id: 1, firstName: "Ichika", givenName: "Hoshino", unit: "light_sound" }] },
      loadFailed: false
    });
    mocks.aggregateGameCharacterUnitsByRegion.mockResolvedValue({
      data: { items: [] },
      loadFailed: false
    });
    mocks.fetchUnitProfiles.mockResolvedValue([{ unit: "light_sound", unitName: "Leo/need" }]);
  });

  it("names each character's unit and reports nothing missing", async () => {
    const onIncomplete = vi.fn();
    const options = await fetchMissionCharacterOptions("https://m", "jp", onIncomplete);
    expect(options).toEqual([expect.objectContaining({ id: 1, unitName: "Leo/need" })]);
    expect(onIncomplete).not.toHaveBeenCalled();
  });

  it.each([
    ["fail", () => mocks.fetchUnitProfiles.mockRejectedValue(new Error("down"))],
    ["come back empty", () => mocks.fetchUnitProfiles.mockResolvedValue([])]
  ])("still lists the characters when the unit profiles %s, and says so", async (_n, arrange) => {
    arrange();
    const onIncomplete = vi.fn();
    const options = await fetchMissionCharacterOptions("https://m", "jp", onIncomplete);
    expect(options).toEqual([expect.objectContaining({ id: 1, unitName: null })]);
    expect(onIncomplete).toHaveBeenCalledOnce();
  });

  it("fails when the characters cannot be loaded", async () => {
    mocks.aggregateGameCharactersByRegion.mockResolvedValue({ loadFailed: true });
    await expect(fetchMissionCharacterOptions("https://m", "jp")).rejects.toThrow();
  });
});
