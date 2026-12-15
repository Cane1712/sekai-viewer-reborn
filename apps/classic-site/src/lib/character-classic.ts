// Data shapes and image URLs of the character, unit and costume pages; browser-safe.
import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
import type { SupportedRegion } from "#content/lib/domain/regions.js";

/** One unit section of the character list: its logo links to the unit page. */
export type CharacterListUnit = {
  unit: string;
  unitName: string;
  characters: { id: number; name: string }[];
};

/**
 * One section of the character list: a unit or, with `unit: null`, the characters of no known
 * unit ("Other characters").
 */
export type CharacterListGroup = {
  key: string;
  unit: string | null;
  unitName: string | null;
  characters: { id: number; name: string }[];
};

/** The four colors listed from the character's own `gameCharacterUnits` row. */
export const CHARACTER_COLOR_KEYS = [
  "colorCode",
  "skinColorCode",
  "skinShadowColorCode1",
  "skinShadowColorCode2"
] as const;
export type CharacterColorKey = (typeof CHARACTER_COLOR_KEYS)[number];

/**
 * The `characterProfiles` fields in the game's column order, which is the order the page lists
 * them in (every field but `characterId` and `scenarioId`).
 */
export const CHARACTER_PROFILE_KEYS = [
  "characterVoice",
  "birthday",
  "height",
  "school",
  "schoolYear",
  "hobby",
  "specialSkill",
  "favoriteFood",
  "hatedFood",
  "weak",
  "introduction"
] as const;
export type CharacterProfileKey = (typeof CHARACTER_PROFILE_KEYS)[number];

export type CharacterSupportUnit = { unit: string; unitName: string };

export type ClassicCharacterDetail = {
  id: number;
  name: string;
  /** `firstNameRuby givenNameRuby` (the Furigana row). */
  ruby: string | null;
  gender: string | null;
  unit: string | null;
  unitName: string | null;
  colors: Record<CharacterColorKey, string | null>;
  /** Only the profile fields the region's data has, in `CHARACTER_PROFILE_KEYS` order. */
  profile: { key: CharacterProfileKey; value: string }[];
  /** A Virtual Singer's other units; empty for every other character. */
  supportUnits: CharacterSupportUnit[];
};

/** A card in the character's card gallery. */
export type CharacterGalleryCard = {
  id: number;
  prefix: string | null;
  assetbundleName: string | null;
  attr: string | null;
  rarityType: string | null;
  /** Birthday cards start trained; the thumbnail shows the trained art for them. */
  trained: boolean;
};

export type CharacterCostumePartType = "body" | "hair" | "head";
export const CHARACTER_COSTUME_PART_TYPES: readonly CharacterCostumePartType[] = [
  "body",
  "hair",
  "head"
];

/** One `costume3ds` row of the character (the fields the page shows). */
export type CharacterCostumePart = {
  id: number;
  groupId: number;
  colorId: number;
  partType: string;
  name: string;
  assetbundleName: string;
};

export type CharacterCostumeParts = Record<CharacterCostumePartType, CharacterCostumePart[]>;

const regionAsset = (region: SupportedRegion, path: string): string =>
  getRemoteAssetEndpointURL(path, region);

/** The character select tile of the character list. */
export const characterSelectImageURL = (region: SupportedRegion, id: number): string =>
  regionAsset(region, `character/character_select/chr_tl_${id}.webp`);

/** The trimmed character art (first image tab). */
export const characterTrimImageURL = (region: SupportedRegion, id: number): string =>
  regionAsset(region, `character/character_trim/chr_trim_${id}.webp`);

/** The horizontal name label (second image tab). */
export const characterLabelHImageURL = (region: SupportedRegion, id: number): string =>
  regionAsset(region, `character/label/chr_h_lb_${id}.webp`);

/** The vertical name label (third image tab). */
export const characterLabelVImageURL = (region: SupportedRegion, id: number): string =>
  regionAsset(region, `character/label_vertical/chr_v_lb_${id}.webp`);

export const costumePartThumbnailURL = (region: SupportedRegion, assetbundleName: string): string =>
  regionAsset(region, `thumbnail/costume/${assetbundleName}.webp`);

/** A song of the unit page's Music block. */
export type UnitSong = { id: number; title: string; assetbundleName: string | null };
