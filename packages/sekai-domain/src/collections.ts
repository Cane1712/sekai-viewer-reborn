// Collection items of the master API as lists show them: costumes (3D outfits), honors
// (titles), stamps and comics.
import { num, obj, str, time } from "./values.js";

const numbers = (value: unknown): number[] =>
  (Array.isArray(value) ? value : [])
    .map(num)
    .filter((item): item is number => item !== null && Number.isInteger(item));

const strings = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).map(str).filter((item): item is string => item !== null);

/** A 3D outfit (`costume3dOutfits`): one costume in all its colors and parts. */
export type CostumeSummary = {
  readonly id: number;
  readonly name: string;
  readonly designer: string | null;
  readonly characterIds: number[];
  /** `body`, `head`, `hair`… */
  readonly partTypes: string[];
  readonly thumbnailAssetBundleName: string | null;
  readonly publishedAt: number | null;
};

export const toCostumeSummary = (value: unknown): CostumeSummary | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const designer = str(raw.designer);
  return {
    id,
    name: str(raw.name) ?? "",
    designer: designer === "-" ? null : designer,
    characterIds: numbers(raw.characterIds),
    partTypes: strings(raw.partTypes),
    thumbnailAssetBundleName: str(raw.thumbnailAssetbundleName),
    publishedAt: time(raw.publishedAt)
  };
};

/** A title (`honors`), with its group and the condition of its first level. */
export type HonorSummary = {
  readonly id: number;
  readonly name: string;
  /** `low`, `middle`, `high`, `highest`. */
  readonly rarity: string | null;
  readonly assetBundleName: string | null;
  readonly groupName: string | null;
  /** `character`, `event`, `achievement`, `rank_match`… */
  readonly honorType: string | null;
  readonly description: string | null;
  readonly levels: number;
};

export const toHonorSummary = (value: unknown): HonorSummary | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const group = obj(raw.group);
  const levels = Array.isArray(raw.levels) ? raw.levels.map(obj) : [];
  return {
    id,
    name: str(raw.name) ?? str(group?.name) ?? "",
    rarity: str(raw.honorRarity),
    assetBundleName: str(raw.assetbundleName),
    groupName: str(group?.name),
    honorType: str(group?.honorType),
    description: str(levels[0]?.description),
    levels: levels.length
  };
};

export type StampSummary = {
  readonly id: number;
  /** The name without the "[スタンプ]" style prefix the game puts before it. */
  readonly name: string;
  readonly assetBundleName: string | null;
  readonly characterIds: number[];
  readonly description: string | null;
};

const stampPrefix = /^\s*[[［【][^\]］】]*[\]］】]\s*/;

export const toStampSummary = (value: unknown): StampSummary | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: (str(raw.name) ?? "").replace(stampPrefix, ""),
    assetBundleName: str(raw.assetbundleName),
    characterIds: numbers(raw.characterIds),
    description: str(raw.description)
  };
};

/** A one-frame comic, unlocked between two player ranks. */
export type ComicSummary = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  readonly fromUserRank: number | null;
};

export const toComicSummary = (value: unknown): ComicSummary | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    title: str(raw.title) ?? "",
    assetBundleName: str(raw.assetbundleName),
    fromUserRank: num(raw.fromUserRank)
  };
};
