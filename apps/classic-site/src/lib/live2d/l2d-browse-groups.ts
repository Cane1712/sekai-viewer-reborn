import {
  getLive2dCharacterGroupKey,
  getLive2dCharacterTypeKey,
  type Live2dCharacterType
} from "#media-lab/lib/live2d/character-grouping.js";

type Live2dCharacterFields = {
  readonly id: string;
  readonly characterId?: number | null;
  readonly characterType?: string | null;
};

export type Live2dBrowseGroup<TModel> = {
  readonly id: string;
  readonly characterId: string | null;
  readonly characterType: string | null;
  readonly name: string | null;
  readonly models: TModel[];
};

export type Live2dBrowseTypeGroup<TModel> = {
  readonly key: Live2dCharacterType;
  readonly groups: Live2dBrowseGroup<TModel>[];
};

type Live2dBrowseCharacter = {
  readonly id: number | string | null;
  readonly characterType?: string | null;
  readonly name?: string | null;
};

const LIVE2D_CHARACTER_TYPE_ORDER: readonly Live2dCharacterType[] = [
  "game_character",
  "sub_game_character",
  "mob"
];

const metadataText = (value: unknown): string | null =>
  typeof value === "string" || typeof value === "number" ? String(value) : null;

/**
 * Models grouped by character (in the order of `characters`, then first-seen), the groups split
 * into the game / sub / mob character-type tabs. Empty groups and tabs are left out; a model
 * with an unknown character type is not listed in any tab.
 */
export const groupLive2dModels = <TModel extends Live2dCharacterFields>(
  models: readonly TModel[],
  characters: readonly Live2dBrowseCharacter[]
): Live2dBrowseTypeGroup<TModel>[] => {
  const groups = new Map<string, Live2dBrowseGroup<TModel>>();
  const names = new Map<string, string | null>();

  for (const character of characters) {
    if (character.id === null || character.id === undefined) continue;
    const characterId = String(character.id);
    const characterType = character.characterType ?? null;
    const id = getLive2dCharacterGroupKey(characterId, characterType);
    names.set(id, character.name?.trim() || null);
    groups.set(id, { id, characterId, characterType, name: names.get(id) ?? null, models: [] });
  }

  for (const model of models) {
    const characterId = metadataText(model.characterId);
    const characterType = metadataText(model.characterType);
    const id = getLive2dCharacterGroupKey(characterId, characterType);
    let group = groups.get(id);
    if (!group) {
      group = { id, characterId, characterType, name: names.get(id) ?? null, models: [] };
      groups.set(id, group);
    }
    group.models.push(model);
  }

  const filled = [...groups.values()].filter((group) => group.models.length > 0);
  return LIVE2D_CHARACTER_TYPE_ORDER.map((key) => ({
    key,
    groups: filled.filter((group) => getLive2dCharacterTypeKey(group.characterType) === key)
  })).filter((typeGroup) => typeGroup.groups.length > 0);
};
