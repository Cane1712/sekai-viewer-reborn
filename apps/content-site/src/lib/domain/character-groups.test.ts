import { describe, expect, it } from "vitest";
import type { CharacterCatalogueItem } from "#lib/domain/character.js";
import { groupCharactersByUnit, UNASSIGNED_CHARACTER_GROUP } from "./character-groups";

const character = (id: string, unit: string | null): CharacterCatalogueItem => ({
  id,
  firstName: null,
  givenName: null,
  name: `#${id}`,
  romanizedName: null,
  height: null,
  seq: null,
  unit,
  unitRecord: null
});

describe("groupCharactersByUnit", () => {
  it("groups characters by unit in first-seen order with unit profile labels", () => {
    const groups = groupCharactersByUnit(
      [
        character("1", "light_sound"),
        character("5", "idol"),
        character("2", "light_sound"),
        character("21", "piapro")
      ],
      { light_sound: "Leo/need", idol: "MORE MORE JUMP!", piapro: "VIRTUAL SINGER" }
    );

    expect(groups.map(({ key, unit, label }) => ({ key, unit, label }))).toEqual([
      { key: "light_sound", unit: "light_sound", label: "Leo/need" },
      { key: "idol", unit: "idol", label: "MORE MORE JUMP!" },
      { key: "piapro", unit: "piapro", label: "VIRTUAL SINGER" }
    ]);
    expect(groups[0]?.characters.map((item) => item.id)).toEqual(["1", "2"]);
  });

  it("puts characters without a unit or unit profile into one unassigned group", () => {
    const groups = groupCharactersByUnit(
      [character("1", "light_sound"), character("30", null), character("31", "unknown_unit")],
      { light_sound: "Leo/need" }
    );

    expect(groups.map((group) => group.key)).toEqual(["light_sound", UNASSIGNED_CHARACTER_GROUP]);
    expect(groups[1]).toMatchObject({ unit: null, label: null });
    expect(groups[1]?.characters.map((item) => item.id)).toEqual(["30", "31"]);
  });

  it("keeps two unit codes apart when their profiles share a label", () => {
    const groups = groupCharactersByUnit([character("1", "unit_a"), character("2", "unit_b")], {
      unit_a: "Shared",
      unit_b: "Shared"
    });

    expect(groups.map(({ key, label }) => ({ key, label }))).toEqual([
      { key: "unit_a", label: "Shared" },
      { key: "unit_b", label: "Shared" }
    ]);
  });

  it("returns no groups for an empty catalogue", () => {
    expect(groupCharactersByUnit([], {})).toEqual([]);
  });
});
