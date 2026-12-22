// Which models belong to a character, and how the model viewer names them. The Live2D models are
// listed by the storage host's `live2d/model_list.json` (the source the other apps use); the
// chibi (Spine) models by master data `costume2ds`. Neither has costume names, so a model is named
// by its asset name.

/** One entry of `live2d/model_list.json` on the Live2D bucket. */
export type Live2dListItem = {
  readonly modelName: string;
  readonly modelBase: string;
  readonly modelPath: string;
  readonly modelFile: string;
};

/** A game character's asset names carry its two-digit ID: `v2_20mizuki_casual`, `sd_01ichika_normal`. */
const CHARACTER_TOKEN = /(?:^|_)(\d{2})([a-z]+)(?:_|$)/;

/** The game character (1–26) an asset name belongs to, or null. */
export const assetCharacterId = (name: string): number | null => {
  const match = CHARACTER_TOKEN.exec(name);
  if (!match) return null;
  const id = Number(match[1]);
  return id >= 1 && id <= 26 ? id : null;
};

export const parseModelList = (raw: unknown): Live2dListItem[] =>
  (Array.isArray(raw) ? raw : []).flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) return [];
    const { modelName, modelBase, modelPath, modelFile } = item as Record<string, unknown>;
    return typeof modelName === "string" &&
      typeof modelBase === "string" &&
      typeof modelPath === "string" &&
      typeof modelFile === "string"
      ? [{ modelName, modelBase, modelPath, modelFile }]
      : [];
  });

/**
 * A character's own Live2D models (main and collaboration folders, not the side characters'),
 * one per costume: the last version listed for each.
 */
export const characterModels = (
  list: readonly Live2dListItem[],
  characterId: number
): Live2dListItem[] => {
  const byBase = new Map<string, Live2dListItem>();
  for (const item of list) {
    const folder = item.modelPath.split("/")[1];
    if (folder !== "main" && folder !== "collabo") continue;
    if (assetCharacterId(item.modelBase) !== characterId) continue;
    byBase.set(item.modelBase, item);
  }
  return [...byBase.values()];
};

/**
 * The model a `costume` query names: by its costume (`modelBase`), or by one version's own name
 * (`21miku_collabo01_t2`, the old Media Lab addresses), which leads to its costume.
 */
export const costumeModel = (
  list: readonly Live2dListItem[],
  models: readonly Live2dListItem[],
  costume: string | null
): Live2dListItem | null => {
  if (costume === null) return null;
  const base = list.find((item) => item.modelName === costume)?.modelBase;
  return models.find((model) => model.modelBase === costume || model.modelBase === base) ?? null;
};

/** The short unit names Virtual Singer costumes use, by master-data unit code. */
const unitCostume: Readonly<Record<string, string>> = {
  light_sound: "band",
  idol: "idol",
  street: "street",
  theme_park: "wonder",
  school_refusal: "night"
};

/**
 * The model a character opens with: their current unit costume (for a Virtual Singer, the one
 * of `supportUnit`), else their normal costume, else the first.
 */
export const defaultModel = (
  models: readonly Live2dListItem[],
  supportUnit: string | null = null
): Live2dListItem | null => {
  const costume = (supportUnit && unitCostume[supportUnit]) || null;
  const wanted = costume ? [costume, "normal"] : ["unit", "normal"];
  for (const name of wanted) {
    for (const prefix of ["v2_", ""]) {
      const found = models.find(
        (model) =>
          model.modelBase.startsWith(prefix) &&
          (prefix !== "" || !model.modelBase.startsWith("v2_")) &&
          model.modelBase.endsWith(`_${name}`) &&
          assetCharacterId(model.modelBase) !== null
      );
      if (found) return found;
    }
  }
  return models[0] ?? null;
};

/**
 * A model's costume as words from its asset name: `v2_20mizuki_casual` is "casual",
 * `clb01_21miku` "clb01", `sd_01ichika_normal` "normal"; empty for a character's base model.
 */
export const costumeLabel = (assetName: string): string => {
  const tokens = assetName.split("_");
  const index = tokens.findIndex((token) => CHARACTER_TOKEN.test(token));
  const rest = tokens
    .filter((token, position) => position !== index && token !== "v2" && token !== "sd")
    .join(" ");
  return rest;
};
