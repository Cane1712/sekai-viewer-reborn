import { describe, expect, it } from "vitest";
import {
  copyCardFilters,
  countActiveCardFilters,
  emptyCardFilters,
  filterStoryAreas,
  filterStoryCharacters,
  filterStoryGroups,
  filterStoryUnits,
  groupStoryCharactersByUnit,
  nextSortState,
  pickSelectedOrFirst,
  episodeEyebrow,
  pickerMetaLine,
  sumBy,
  toggleValue
} from "./story-picker-view";

describe("story picker filters", () => {
  it("keeps matching group items and drops emptied groups", () => {
    const groups = [
      { key: "1", label: "A", items: [{ storyId: "1-1", label: "Opening" }] },
      { key: "2", label: "B", items: [{ storyId: "2-1", label: "Finale" }] }
    ];
    expect(filterStoryGroups(groups, "")).toBe(groups);
    expect(filterStoryGroups(groups, "open").map((group) => group.key)).toEqual(["1"]);
    expect(filterStoryGroups(groups, "2-1").map((group) => group.key)).toEqual(["2"]);
  });

  it("matches characters by name or story id", () => {
    const characters = [
      { characterId: 1, storyId: "1", name: "Ichika Hoshino", avatarUrl: null },
      { characterId: 2, storyId: "2", name: null, avatarUrl: null }
    ];
    expect(filterStoryCharacters(characters, "ichika").map((c) => c.characterId)).toEqual([1]);
    expect(filterStoryCharacters(characters, "2").map((c) => c.characterId)).toEqual([2]);
  });

  it("groups characters by unit in the game's order, unknown units last", () => {
    const character = (characterId: number, unit?: string | null) => ({
      characterId,
      storyId: String(characterId),
      name: null,
      avatarUrl: null,
      unit
    });
    const groups = groupStoryCharactersByUnit([
      character(21, "piapro"),
      character(99, null),
      character(5, "idol"),
      character(1, "light_sound"),
      character(98, "collab"),
      character(2, "light_sound")
    ]);
    expect(groups.map((group) => group.unit)).toEqual(["light_sound", "idol", "piapro", null]);
    expect(groups[0].characters.map((c) => c.characterId)).toEqual([1, 2]);
    expect(groups[3].characters.map((c) => c.characterId)).toEqual([99, 98]);
    expect(groupStoryCharactersByUnit([])).toEqual([]);
  });

  it("keeps an area when a talk or the area itself matches", () => {
    const areas = [
      {
        areaId: 5,
        name: "Classroom",
        thumbnailUrl: null,
        talks: [{ storyId: "10", scenarioId: "areatalk_a", characterIds: [] }]
      },
      { areaId: 6, name: "Stage", subName: "MMJ", thumbnailUrl: null, talks: [] }
    ];
    expect(filterStoryAreas(areas, "areatalk_a")[0]?.talks).toHaveLength(1);
    expect(filterStoryAreas(areas, "mmj").map((area) => area.areaId)).toEqual([6]);
    // An area that matches by name keeps every talk.
    expect(filterStoryAreas(areas, "classroom")[0]?.talks).toHaveLength(1);
    expect(filterStoryAreas(areas, "zzz")).toEqual([]);
  });

  it("keeps a unit when an episode or the unit itself matches", () => {
    const units = [
      {
        unit: "light_sound",
        unitName: "Leo/need",
        groups: [
          {
            groupId: 1,
            categoryUnit: "none",
            episodes: [{ storyId: "ls-1-1", title: "Opening", bannerUrl: "a.webp" }]
          }
        ]
      }
    ];
    expect(filterStoryUnits(units, "opening")[0]?.groups[0]?.episodes).toHaveLength(1);
    // A unit that matches by name keeps every episode.
    expect(filterStoryUnits(units, "leo")[0]?.groups[0]?.episodes).toHaveLength(1);
    expect(filterStoryUnits(units, "zzz")).toEqual([]);
  });
});

describe("story picker selection and sort", () => {
  it("shows the stored choice while listed and the first entry otherwise", () => {
    const list = [{ id: 1 }, { id: 2 }];
    expect(pickSelectedOrFirst(list, (entry) => entry.id, 2)).toEqual({ id: 2 });
    expect(pickSelectedOrFirst(list, (entry) => entry.id, 9)).toEqual({ id: 1 });
    expect(pickSelectedOrFirst(list, (entry) => entry.id, null)).toEqual({ id: 1 });
    expect(pickSelectedOrFirst([], (entry: { id: number }) => entry.id, 1)).toBeNull();
  });

  it("starts a new sort field descending and flips the active one", () => {
    expect(nextSortState({ by: "startAt", order: "asc" }, "id")).toEqual({
      by: "id",
      order: "desc"
    });
    expect(nextSortState({ by: "id", order: "desc" }, "id")).toEqual({ by: "id", order: "asc" });
    expect(nextSortState({ by: "id", order: "asc" }, "id")).toEqual({ by: "id", order: "desc" });
  });
});

describe("card filter helpers", () => {
  it("counts chosen values and the two switches", () => {
    expect(countActiveCardFilters(emptyCardFilters())).toBe(0);
    const filters = {
      ...emptyCardFilters(),
      units: ["idol"],
      attrs: ["cute", "cool"],
      has3dmvCutIn: true,
      showUnreleased: false
    };
    expect(countActiveCardFilters(filters)).toBe(5);
  });

  it("copies filters without sharing arrays", () => {
    const filters = { ...emptyCardFilters(), units: ["idol"] };
    const copy = copyCardFilters(filters);
    copy.units.push("street");
    expect(filters.units).toEqual(["idol"]);
  });

  it("toggles a value in a list", () => {
    expect(toggleValue(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleValue(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("episode eyebrow", () => {
  it("formats bare numbers and keeps game labels", () => {
    const format = (episodeNo: string) => `Episode ${episodeNo}`;
    expect(episodeEyebrow("3", format)).toBe("Episode 3");
    expect(episodeEyebrow("第3話", format)).toBe("第3話");
    expect(episodeEyebrow(undefined, format)).toBeUndefined();
  });
});

describe("picker meta line", () => {
  it("joins the region with a known count", () => {
    expect(pickerMetaLine("JP", "3 stories")).toBe("JP · 3 stories");
    expect(pickerMetaLine("JP", null)).toBe("JP");
  });

  it("sums counts over a list", () => {
    expect(sumBy([{ n: 2 }, { n: 3 }], (entry) => entry.n)).toBe(5);
  });
});
