import type {
  ChibiCatalogCharacter,
  ChibiCatalogModel
} from "#media-lab/lib/chibi/chibi-catalog.js";

export interface ChibiModelGroup {
  /** `all`, `character:<id>` or `others`. */
  readonly value: string;
  /** The character's name; null for `all` and `others`. */
  readonly name: string | null;
  readonly count: number;
}

/** Every model, then each character's, then the others; empty groups are left out. */
export const chibiModelGroups = (
  models: readonly ChibiCatalogModel[],
  characters: readonly ChibiCatalogCharacter[]
): ChibiModelGroup[] => {
  const characterGroups = characters
    .map((character) => ({
      value: `character:${character.id}`,
      name: character.name,
      count: models.filter((model) => model.characterId === character.id).length
    }))
    .filter((group) => group.count > 0);
  const others = models.filter((model) => model.characterId === null).length;
  return [
    { value: "all", name: null, count: models.length },
    ...characterGroups,
    ...(others > 0 ? [{ value: "others", name: null, count: others }] : [])
  ];
};

/** An unknown group keeps every model. */
export const chibiModelsInGroup = (
  models: readonly ChibiCatalogModel[],
  group: string
): readonly ChibiCatalogModel[] => {
  if (group === "others") return models.filter((model) => model.characterId === null);
  const match = /^character:(\d+)$/.exec(group);
  if (!match) return models;
  const id = Number(match[1]);
  return models.filter((model) => model.characterId === id);
};

/** The asset name, then the character's name so typing a character name finds its models. */
export const chibiModelOptionLabel = (
  modelName: string,
  characterName: string | null,
  updatedLabel: string | null
): string =>
  `${modelName}${characterName ? ` · ${characterName}` : ""}${updatedLabel ? ` (${updatedLabel})` : ""}`;
