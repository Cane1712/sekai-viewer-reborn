import type { CharacterCatalogueItem } from "#lib/domain/character.js";

export const UNASSIGNED_CHARACTER_GROUP = "__unassigned";

export type CharacterUnitGroup = {
  /** Stable key: the unit code, or `UNASSIGNED_CHARACTER_GROUP`. */
  key: string;
  /** Unit code shared by the group's characters; null for the unassigned group. */
  unit: string | null;
  /** Unit display name from the unit profiles; null for the unassigned group. */
  label: string | null;
  characters: CharacterCatalogueItem[];
};

/**
 * Group characters by unit in first-seen order. Characters whose unit has no unit profile
 * share one unassigned group, so a unit missing from the profiles never gets a bare code label.
 */
export const groupCharactersByUnit = (
  characters: readonly CharacterCatalogueItem[],
  unitNames: Readonly<Record<string, string>>
): CharacterUnitGroup[] => {
  const groups = new Map<string, CharacterUnitGroup>();
  for (const character of characters) {
    const label = character.unit ? (unitNames[character.unit] ?? null) : null;
    const key = label && character.unit ? character.unit : UNASSIGNED_CHARACTER_GROUP;
    const group = groups.get(key);
    if (group) {
      group.characters.push(character);
    } else {
      groups.set(key, {
        key,
        unit: key === UNASSIGNED_CHARACTER_GROUP ? null : character.unit,
        label: key === UNASSIGNED_CHARACTER_GROUP ? null : label,
        characters: [character]
      });
    }
  }
  return [...groups.values()];
};
