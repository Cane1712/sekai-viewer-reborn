import type {
  SharedCostume3dOutfitDetailResponse,
  SharedCostume3dOutfitResponse
} from "@platform/sekai-master-api-sdk";
import { readSpoilerQuery } from "#lib/spoiler-query.js";

export type CostumeOutfit = SharedCostume3dOutfitResponse;
export type CostumeOutfitDetail = SharedCostume3dOutfitDetailResponse;

/** The rarities every region's outfits use. */
export const costumeRarities = ["normal", "rare"] as const;
export type CostumeRarity = (typeof costumeRarities)[number];

export type CostumeListQuery = {
  name: string;
  rarity: CostumeRarity | null;
  /** A character the outfit must have. */
  characterId: number | null;
  sortOrder: "asc" | "desc";
  /** Whether unpublished costumes are listed; the layout keeps it in step with the setting. */
  spoiler: boolean;
};

export const parseCostumeListQuery = (searchParams: URLSearchParams): CostumeListQuery => {
  const rarity = searchParams.get("rarity");
  const rawCharacter = searchParams.get("character");
  const characterId = Number(rawCharacter);
  return {
    name: searchParams.get("name")?.trim() ?? "",
    rarity: costumeRarities.find((value) => value === rarity) ?? null,
    characterId:
      rawCharacter !== null && Number.isSafeInteger(characterId) && characterId > 0
        ? characterId
        : null,
    sortOrder: searchParams.get("sort_order") === "desc" ? "desc" : "asc",
    spoiler: readSpoilerQuery(searchParams)
  };
};

/** The page URL's query for a costume list query, without defaults. */
export const toCostumeSearchParams = (query: CostumeListQuery, page?: number): URLSearchParams => {
  const params = new URLSearchParams();
  if (page !== undefined) params.set("page", String(page));
  if (query.name) params.set("name", query.name);
  if (query.rarity !== null) params.set("rarity", query.rarity);
  if (query.characterId !== null) params.set("character", String(query.characterId));
  if (query.sortOrder === "desc") params.set("sort_order", "desc");
  if (query.spoiler) params.set("spoiler", "true");
  return params;
};

export type CostumePart = { partType: string; thumbnail: string };
export type CostumeColor = { id: number; name: string | null; parts: CostumePart[] };

const partOrder = ["body", "head", "hair"];
const partRank = (partType: string): number => {
  const rank = partOrder.indexOf(partType);
  return rank < 0 ? partOrder.length : rank;
};

/**
 * Each color of the outfit with its parts. Characters usually share a part's thumbnail, so each
 * distinct thumbnail shows once, body first.
 */
export const getCostumeColors = (outfit: CostumeOutfitDetail): CostumeColor[] =>
  (outfit.colors ?? []).flatMap((color) => {
    if (color.id === undefined) return [];
    const parts: CostumePart[] = [];
    for (const costume of outfit.costumes ?? []) {
      const thumbnail = costume.thumbnailAssetbundleName;
      if (
        costume.colorId === color.id &&
        costume.partType &&
        thumbnail &&
        !parts.some((part) => part.thumbnail === thumbnail)
      ) {
        parts.push({ partType: costume.partType, thumbnail });
      }
    }
    parts.sort((left, right) => partRank(left.partType) - partRank(right.partType));
    return [{ id: color.id, name: color.name ?? null, parts }];
  });

export type CostumeVariant = { thumbnail: string; colorId: number; colorName: string | null };
export type CostumePartGroup = { partType: string; variants: CostumeVariant[] };

/**
 * The colors' parts grouped by part type (body, head, hair, then others in order of
 * appearance). A thumbnail shows once per part, with the first color that uses it.
 */
export const getCostumePartGroups = (colors: readonly CostumeColor[]): CostumePartGroup[] => {
  const groups = new Map<string, CostumePartGroup>();
  for (const color of colors) {
    for (const part of color.parts) {
      const group = groups.get(part.partType) ?? { partType: part.partType, variants: [] };
      groups.set(part.partType, group);
      if (!group.variants.some((variant) => variant.thumbnail === part.thumbnail)) {
        group.variants.push({
          thumbnail: part.thumbnail,
          colorId: color.id,
          colorName: color.name
        });
      }
    }
  }
  return [...groups.values()].sort(
    (left, right) => partRank(left.partType) - partRank(right.partType)
  );
};

/** The different ways to obtain the outfit, in costume order. */
export const getCostumeObtainMethods = (outfit: CostumeOutfitDetail): string[] => [
  ...new Set((outfit.costumes ?? []).flatMap((costume) => costume.howToObtain ?? []))
];

/** How many wearer avatars a costume tile shows before it summarises the rest. */
export const COSTUME_TILE_WEARER_LIMIT = 4;

export type CostumeWearers = {
  /** The first distinct wearers, in the outfit's order, to show as avatars. */
  shown: number[];
  /** How many distinct wearers the avatars leave out. */
  hidden: number;
  /** Every distinct wearer. */
  total: number;
};

/** The outfit's distinct wearers, split into the avatars a tile shows and the rest. */
export const getCostumeWearers = (
  characterIds: readonly number[] | null | undefined,
  limit = COSTUME_TILE_WEARER_LIMIT
): CostumeWearers => {
  const distinct = [...new Set(characterIds ?? [])].filter((id) => id > 0);
  const shown = distinct.slice(0, Math.max(0, limit));
  return { shown, hidden: distinct.length - shown.length, total: distinct.length };
};
