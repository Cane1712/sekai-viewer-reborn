import type { MissionCharacterOption } from "#lib/domain/mission.js";
import { parseCharacterList, parseCharacterUnits } from "#lib/server/character-list.js";
import {
  aggregateGameCharactersByRegion,
  aggregateGameCharacterUnitsByRegion
} from "#lib/server/character-pages.js";
import { fetchUnitProfiles } from "#lib/server/unit-profiles.js";

/**
 * Characters in `seq` order for the Character Missions picker, with their unit names. Without
 * the unit profiles the characters still load without unit names, and `onIncomplete` is called.
 */
export const fetchMissionCharacterOptions = async (
  baseUrl: string,
  region: string,
  onIncomplete: () => void = () => {}
): Promise<MissionCharacterOption[]> => {
  const [charactersResult, unitsResult, profiles] = await Promise.all([
    aggregateGameCharactersByRegion(baseUrl, region, "seq", "asc"),
    aggregateGameCharacterUnitsByRegion(baseUrl, region, "id", "asc"),
    fetchUnitProfiles(baseUrl, region).catch(() => [])
  ]);
  if (profiles.length === 0) onIncomplete();
  if (charactersResult.loadFailed || unitsResult.loadFailed) {
    throw new Error("Failed to load mission characters.");
  }
  const unitNames = new Map(profiles.map((profile) => [profile.unit, profile.unitName]));
  return parseCharacterList(charactersResult.data, parseCharacterUnits(unitsResult.data)).flatMap(
    (character) => {
      const id = Number(character.id);
      if (!Number.isSafeInteger(id) || id <= 0) return [];
      return [
        {
          id,
          name: character.name,
          unit: character.unit,
          unitName: character.unit ? (unitNames.get(character.unit) ?? null) : null
        }
      ];
    }
  );
};
