// Grouped by unit on the server so the whole list renders in the first response.
import { load as rebornLoad } from "#content/routes/characters/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/characters/[region]/$types.js";
import { groupCharactersByUnit } from "#content/lib/domain/character-groups.js";
import { normalizeUnitIconSlug } from "@platform/ui-shell";
import type { CharacterListGroup } from "#classic/character-classic.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export type CharacterListPayload = { groups: CharacterListGroup[]; loadFailed: boolean };

export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  const result = await reborn.catalogue;
  const unitProfiles: Record<string, string> =
    "unitProfiles" in result ? (result.unitProfiles as Record<string, string>) : {};
  const catalogue: CharacterListPayload = result.loadFailed
    ? { groups: [], loadFailed: true }
    : {
        // Units in the game's order (the characters' `seq`), "Other characters" last.
        groups: groupCharactersByUnit(result.items, unitProfiles)
          .map((group) => ({
            key: group.key,
            unit: group.unit ? normalizeUnitIconSlug(group.unit) : null,
            unitName: group.label,
            characters: group.characters
              .map((character) => ({ id: Number(character.id), name: character.name }))
              .filter((character) => Number.isSafeInteger(character.id))
          }))
          .sort((left, right) => Number(left.unit === null) - Number(right.unit === null)),
        loadFailed: false
      };
  return { region: reborn.region, catalogue };
};
