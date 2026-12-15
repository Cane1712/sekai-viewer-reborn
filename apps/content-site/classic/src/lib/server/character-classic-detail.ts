// The character page rows the shared character load does not carry.
import {
  getGameCharactersByRegionById,
  getGameCharactersByRegionByIdProfile
} from "@platform/sekai-master-api-sdk";
import {
  CHARACTER_COLOR_KEYS,
  CHARACTER_PROFILE_KEYS,
  type CharacterCostumePart,
  type CharacterGalleryCard,
  type ClassicCharacterDetail
} from "#classic/character-classic.js";
import { aggregateGameCharacterUnitsByRegion } from "#lib/server/character-pages.js";
import { fetchUnitProfiles } from "#lib/server/unit-profiles.js";
import { fetchCharacterSupportUnits } from "./character-game-data";

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const getString = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
};

const getNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

type UnitName = { unit: string; unitName: string };

/**
 * The character detail from the character, its profile, the region's character unit rows
 * and unit names. `supportUnits` are the Virtual Singer's other units that have cards of
 * theirs; the caller passes them already checked.
 */
export const buildClassicCharacterDetail = ({
  character,
  profile,
  unitRows,
  unitNames,
  supportUnits = []
}: {
  character: unknown;
  profile: unknown;
  unitRows: readonly unknown[];
  unitNames: readonly UnitName[];
  supportUnits?: readonly string[];
}): ClassicCharacterDetail | null => {
  const node = getObject(character);
  const id = getNumber(node?.id);
  if (!node || id === null) return null;
  const firstName = getString(node.firstName);
  const givenName = getString(node.givenName);
  const unit = getString(node.unit);
  const rows = unitRows
    .map(getObject)
    .filter((row): row is Record<string, unknown> => row !== null)
    .filter((row) => getNumber(row.gameCharacterId) === id);
  const ownRow = rows.find((row) => getString(row.unit) === unit) ?? rows[0] ?? null;
  const nameOf = (value: string): string =>
    unitNames.find((entry) => entry.unit === value)?.unitName ?? value;
  const profileNode = getObject(profile);
  const ruby = [getString(node.firstNameRuby), getString(node.givenNameRuby)]
    .filter((part): part is string => part !== null)
    .join(" ");
  return {
    id,
    name: [firstName, givenName].filter(Boolean).join(" ") || `#${id}`,
    ruby: ruby || null,
    gender: getString(node.gender),
    unit,
    unitName: unit ? nameOf(unit) : null,
    colors: Object.fromEntries(
      CHARACTER_COLOR_KEYS.map((key) => [key, getString(ownRow?.[key])])
    ) as ClassicCharacterDetail["colors"],
    profile: CHARACTER_PROFILE_KEYS.flatMap((key) => {
      const value = getString(profileNode?.[key]);
      return value === null ? [] : [{ key, value }];
    }),
    supportUnits: supportUnits.map((value) => ({ unit: value, unitName: nameOf(value) }))
  };
};

/** The Virtual Singer's unit rows other than its own unit, in row order. */
export const listOtherCharacterUnits = (
  characterId: number,
  ownUnit: string | null,
  unitRows: readonly unknown[]
): string[] => [
  ...new Set(
    unitRows.flatMap((raw) => {
      const row = getObject(raw);
      const unit = getString(row?.unit);
      return row && unit && unit !== ownUnit && getNumber(row.gameCharacterId) === characterId
        ? [unit]
        : [];
    })
  )
];

export const parseCharacterGalleryCards = (payload: unknown): CharacterGalleryCard[] => {
  const root = getObject(payload);
  const items = Array.isArray(root?.items) ? root.items : [];
  return items
    .map((raw): CharacterGalleryCard | null => {
      const node = getObject(raw);
      const id = getNumber(node?.id);
      if (!node || id === null) return null;
      const rarityType = getString(getObject(node.cardRarity)?.cardRarityType);
      return {
        id,
        prefix: getString(node.prefix),
        assetbundleName: getString(node.assetbundleName),
        attr: getString(node.attr),
        rarityType,
        trained:
          rarityType === "rarity_birthday" &&
          getString(node.initialSpecialTrainingStatus) === "done"
      };
    })
    .filter((card): card is CharacterGalleryCard => card !== null);
};

export const parseCharacterCostumeParts = (items: readonly unknown[]): CharacterCostumePart[] =>
  items
    .map((raw): CharacterCostumePart | null => {
      const node = getObject(raw);
      const id = getNumber(node?.id);
      const groupId = getNumber(node?.groupId);
      const colorId = getNumber(node?.colorId);
      const partType = getString(node?.partType);
      const assetbundleName = getString(node?.assetbundleName);
      if (id === null || groupId === null || colorId === null || !partType || !assetbundleName) {
        return null;
      }
      return { id, groupId, colorId, partType, name: getString(node?.name) ?? "", assetbundleName };
    })
    .filter((part): part is CharacterCostumePart => part !== null);

export type ClassicCharacterPayload = {
  character: ClassicCharacterDetail | null;
  loadFailed: boolean;
};

/**
 * Reads the character, its profile, the unit rows and names, and for a Virtual Singer the
 * support units, from the cards `spoiler` allows. `character: null` without `loadFailed` means
 * the region lacks the character.
 */
export const loadClassicCharacter = async (
  baseUrl: string,
  region: string,
  characterId: number,
  spoiler = false
): Promise<ClassicCharacterPayload> => {
  const id = String(characterId);
  const [characterResponse, profileResponse, unitsResult, unitNames] = await Promise.all([
    getGameCharactersByRegionById({ baseUrl, path: { region, id } }),
    getGameCharactersByRegionByIdProfile({ baseUrl, path: { region, id } }),
    aggregateGameCharacterUnitsByRegion(baseUrl, region, "id", "asc"),
    fetchUnitProfiles(baseUrl, region).catch((): UnitName[] => [])
  ]);
  if (characterResponse.error || !characterResponse.data) {
    return { character: null, loadFailed: false };
  }
  const unitRows = unitsResult.loadFailed ? [] : unitsResult.data.items;
  const ownUnit = getString(getObject(characterResponse.data)?.unit);
  // Only the Virtual Singers list support units.
  const supportUnits =
    ownUnit === "piapro"
      ? await fetchCharacterSupportUnits(
          baseUrl,
          region,
          characterId,
          listOtherCharacterUnits(characterId, "piapro", unitRows),
          spoiler
        ).catch((): string[] => [])
      : [];
  return {
    character: buildClassicCharacterDetail({
      character: characterResponse.data,
      profile: profileResponse.error ? null : profileResponse.data,
      unitRows,
      unitNames,
      supportUnits
    }),
    loadFailed: false
  };
};
