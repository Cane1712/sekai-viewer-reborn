import {
  num,
  obj,
  objs,
  str,
  toCostumeSummary,
  type CostumeSummary,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";

/** One part of an outfit in one color: its picture and who wears it. */
export type CostumePart = {
  readonly partType: string;
  readonly colorId: number;
  readonly thumbnail: string;
  readonly characterIds: number[];
  readonly howToObtain: string | null;
};

export type CostumeDetail = CostumeSummary & {
  /** `normal`, `rare`… */
  readonly rarity: string | null;
  readonly colors: { readonly id: number; readonly name: string }[];
  readonly parts: CostumePart[];
};

const partOrder = ["body", "head", "hair", "accessory"];
const partRank = (type: string): number => {
  const index = partOrder.indexOf(type);
  return index < 0 ? partOrder.length : index;
};

/**
 * A 3D outfit with its colors and parts. The API lists a part once per character; parts that
 * share a picture (most bodies, a shared hat) are one entry with every character who wears it.
 */
export const toCostumeDetail = (value: unknown): CostumeDetail | null => {
  const summary = toCostumeSummary(value);
  const raw = obj(value);
  if (!summary || !raw) return null;
  const parts = new Map<string, CostumePart & { characterIds: number[] }>();
  for (const costume of objs(raw.costumes)) {
    const partType = str(costume.partType);
    const colorId = num(costume.colorId);
    const thumbnail = str(costume.thumbnailAssetbundleName);
    const characterId = num(costume.characterId);
    if (!partType || colorId === null || !thumbnail) continue;
    const key = `${colorId}/${partType}/${thumbnail}`;
    const part = parts.get(key) ?? {
      partType,
      colorId,
      thumbnail,
      characterIds: [],
      howToObtain: str(costume.howToObtain)
    };
    if (characterId !== null && !part.characterIds.includes(characterId)) {
      part.characterIds.push(characterId);
    }
    parts.set(key, part);
  }
  return {
    ...summary,
    rarity: str(raw.rarity),
    colors: objs(raw.colors)
      .map((color) => ({ id: num(color.id), name: str(color.name) ?? "" }))
      .filter((color): color is { id: number; name: string } => color.id !== null),
    parts: [...parts.values()]
      .map((part) => ({ ...part, characterIds: part.characterIds.sort((a, b) => a - b) }))
      .sort(
        (a, b) =>
          a.colorId - b.colorId ||
          partRank(a.partType) - partRank(b.partType) ||
          (a.characterIds[0] ?? 0) - (b.characterIds[0] ?? 0)
      )
  };
};

/** A 3D outfit; one not out yet opens too (a direct link always does). */
export const loadCostume = async (api: MasterApi, region: Region, id: number) => {
  const costume = toCostumeDetail(
    await api.get(`costume3dOutfits/${region}/${id}`, { spoiler: true })
  );
  if (costume === null) error(404, "Not found");
  return { region, costume };
};

export type CostumeData = Awaited<ReturnType<typeof loadCostume>>;
