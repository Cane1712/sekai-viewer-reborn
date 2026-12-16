/**
 * Maps parsed honor master data onto `HonorDegree` inputs. Pure and free of asset
 * imports so server code, node-env tests, and every app share one set of title rules
 * through the `@platform/ui-shell/honor-degree-adapter` subpath. Asset resolution
 * stays with each app.
 */
import { normalizeHonorDegreeRarity } from "./honor-degree";
import type { HonorDegreeInput } from "./honor-degree.types";

export { toHonorPictureSpec } from "./honor-degree-picture";

export type HonorGroupMetadata = {
  id: number | null;
  name: string | null;
  honorType: string | null;
  backgroundAssetBundleName: string | null;
  frameName: string | null;
  isMedalDisplayed?: boolean;
};

export type HonorLevel = {
  assetBundleName: string | null;
  bonus: number | null;
  description: string | null;
  honorId: number | null;
  honorRarity: string | null;
  level: number | null;
};

export type Honor = {
  id: number;
  assetBundleName: string | null;
  group: HonorGroupMetadata | null;
  groupId: number | null;
  honorMissionType: string | null;
  honorRarity: string | null;
  honorType: string | null;
  honorTypeId: number | null;
  levels: HonorLevel[];
  name: string | null;
  seq: number | null;
};

export type BondsHonorWord = {
  id: number;
  seq: number | null;
  assetBundleName: string | null;
  name: string | null;
  /** How the word is unlocked, for example the Kizuna rank to reach. */
  description: string | null;
};

export type BondsHonorUnit = {
  id: number;
  gameCharacterId: number | null;
  unit: string | null;
  colorCode: string | null;
};

export type BondsHonor = {
  id: number;
  bondsGroupId: number;
  name: string | null;
  honorRarity: string | null;
  levels: { level: number | null; description: string | null }[];
  /** Sorted by seq; the first is the pair's default word. */
  words: BondsHonorWord[];
  units: [BondsHonorUnit | null, BondsHonorUnit | null];
  /** A unit member and a Virtual Singer: the Virtual Singer can wear the member's unit outfit. */
  configurableUnitVirtualSinger: boolean;
};

/**
 * How a player shows a Bonds honor: its word, whether the pair swaps sides (the game's
 * reverse view types), and whether a Virtual Singer wears the partner's unit outfit (the
 * `*_unit_virtual_singer` view types).
 */
export type BondsHonorView = {
  wordId: number | null;
  reverse: boolean;
  unitVirtualSinger: boolean;
};

export const defaultBondsHonorView: BondsHonorView = {
  wordId: null,
  reverse: false,
  unitVirtualSinger: false
};

/** Region data for the Virtual Singer outfit option. */
export type BondsHonorViewData = {
  /** Game character unit IDs by `{gameCharacterId}:{unit}`. */
  characterUnitIds: Record<string, number>;
  /** Unit names by unit key, for example `light_sound`. */
  unitNames: Record<string, string>;
};

export type CatalogueHonorDegree = { main: HonorDegreeInput; sub: HonorDegreeInput };

const LIVE_MASTER_MISSION_TYPES = new Set([
  "easy_full_combo",
  "normal_full_combo",
  "hard_full_combo",
  "expert_full_combo",
  "master_full_combo",
  "master_full_perfect",
  "append_full_combo",
  "append_full_perfect"
]);

const normalizeAssetBundleName = (value: string | null | undefined): string | null => {
  const normalized = value?.trim();
  return normalized || null;
};

type HonorDegreeRarity = ReturnType<typeof normalizeHonorDegreeRarity>;

type HonorDegreeAdapterContext = {
  type: string | null;
  liveMaster: boolean;
  event: boolean;
  background: string | null;
  masterBundle: string | null;
  bundle: string | null;
  frameName: string | null;
  rarity: HonorDegreeRarity;
  level: number | null;
  clearCount: number | null;
  characterStyle: { background: string; word: string } | null;
  medalTier: number;
};

const isPositiveLevel = (level: number | null | undefined): level is number =>
  Number.isSafeInteger(level) && (level ?? 0) > 0;

function getEffectiveHonorLevel(honor: Honor, level: number | null): HonorLevel | undefined {
  const levels = honor.levels.filter((entry) => isPositiveLevel(entry.level));
  if (level !== null) {
    const selected = levels.find((entry) => entry.level === level);
    if (selected) return selected;
  }
  return levels.find((entry) => entry.honorRarity === honor.honorRarity) ?? levels[0];
}

export type CharacterHonorStyleOption = {
  id: number;
  seq: 1 | 2;
  requiredLevel: number;
};

export type HonorDegreeOptions = {
  region: string;
  backgroundId?: number | null;
  wordId?: number | null;
  cataloguePreview?: boolean;
};

// In JP honorBackgrounds and honorWords (master data 7.2.0.11), groups 1–26
// share the same IDs and unlock ranks. The API exposes the title levels, so
// match the style's character rank against those levels for each rarity.
const jpCharacterHonorStyles = [
  { seq: 1, rank: 5 },
  { seq: 2, rank: 180 }
] as const;

function getCharacterHonorStyleGroupId(
  honor: Honor,
  group: HonorGroupMetadata,
  region: string
): number | null {
  const id = group.id ?? honor.groupId;
  return region === "jp" &&
    isPositiveLevel(id) &&
    id <= 26 &&
    (group.honorType ?? honor.group?.honorType ?? honor.honorType) === "character"
    ? id
    : null;
}

const characterHonorStyleId = (groupId: number, seq: number): number => 10000 + 100 * groupId + seq;

export function getCharacterHonorStyleOptions(
  honor: Honor,
  group: HonorGroupMetadata,
  region: string
): CharacterHonorStyleOption[] {
  const groupId = getCharacterHonorStyleGroupId(honor, group, region);
  if (groupId === null) return [];

  const levels = honor.levels.flatMap(({ level, description }) => {
    if (!isPositiveLevel(level)) return [];
    const rank = /ランクを\s*(\d+)\s*まで/.exec(description?.normalize("NFKC") ?? "")?.[1];
    return [{ level, rank: rank === undefined ? null : Number(rank) }];
  });
  const firstLevel = Math.min(...levels.map(({ level }) => level));
  if (!isPositiveLevel(firstLevel)) return [];

  return jpCharacterHonorStyles.flatMap(({ seq, rank }) => {
    // Every rarity starts with the rank-5 style. Later styles require a
    // level in this rarity that reaches their character-rank unlock.
    const requiredLevel =
      seq === 1
        ? firstLevel
        : Math.min(
            ...levels.filter((entry) => (entry.rank ?? 0) >= rank).map(({ level }) => level)
          );
    return isPositiveLevel(requiredLevel)
      ? [{ id: characterHonorStyleId(groupId, seq), seq, requiredLevel }]
      : [];
  });
}

/** Use a level's own threshold or recover the FC/AP ladder used by the game. */
function getLiveMasterPreview(
  honor: Honor,
  level: HonorLevel | undefined
): {
  count: number | null;
  description: string | null;
} {
  const description = level?.description ?? null;
  if (!description || !LIVE_MASTER_MISSION_TYPES.has(honor.honorMissionType ?? "")) {
    return { count: null, description };
  }
  const numbers = description.normalize("NFKC").match(/\d+(?:[ ,]\d{3}\b)*/g);
  const value = numbers?.length === 1 ? Number(numbers[0].replace(/[ ,]/g, "")) : null;
  // CN repeats its first requirement on later levels. The FC/AP mission ladders
  // start at 5 songs, then advance by 10 per step from level 2 across regions.
  const rank = level?.level;
  if (
    value === 5 &&
    isPositiveLevel(rank) &&
    rank > 1 &&
    honor.levels.every((entry) => entry.description === description)
  ) {
    const count = (rank - 1) * 10;
    return { count, description: description.replace(/[5\uff15]/, String(count)) };
  }
  return { count: Number.isSafeInteger(value) ? value : null, description };
}

export function getLiveMasterPreviewRequirement(honor: Honor, level: HonorLevel): string | null {
  return getLiveMasterPreview(honor, level).description;
}

function getHonorDegreeBundle(
  background: string | null,
  liveMaster: boolean,
  selectedLevelBundle: string | null,
  masterBundle: string | null
): string | null {
  if (background !== null) return background;
  if (liveMaster && selectedLevelBundle !== null) return selectedLevelBundle;
  return masterBundle;
}

function getNormalHonorType(
  type: string | null,
  liveMaster: boolean,
  event: boolean
): "event" | "birthday" | "live-master" | "regular" {
  if (liveMaster) return "live-master";
  if (event) return "event";
  if (type === "birthday") return "birthday";
  return "regular";
}

function createRankMatchHonorInput(
  background: string | null,
  masterBundle: string | null,
  rarity: HonorDegreeRarity
): HonorDegreeInput {
  if (background === null && masterBundle === null) return { kind: "empty" };

  return {
    kind: "rank-match",
    assetBundleName: masterBundle,
    backgroundAssetBundleName: background,
    rarity,
    frameBundlePath: "local/honor"
  };
}

function createEventRankAsset(
  event: boolean,
  masterBundle: string | null,
  main: boolean
): { bundlePath: string; resourceName: string } | null {
  if (!event || masterBundle === null) return null;

  let slot: "main" | "sub";
  if (main) {
    slot = "main";
  } else {
    slot = "sub";
  }

  return {
    bundlePath: `honor/${masterBundle}`,
    resourceName: `rank_${slot}.png`
  };
}

function resolveHonorDegreeInput(
  context: HonorDegreeAdapterContext,
  main: boolean
): HonorDegreeInput {
  if (context.type === "rank_match" && !context.liveMaster) {
    return createRankMatchHonorInput(context.background, context.masterBundle, context.rarity);
  }
  if (context.event && context.masterBundle === null) return { kind: "empty" };

  return {
    kind: "normal",
    honorType: getNormalHonorType(context.type, context.liveMaster, context.event),
    assetBundleName: context.bundle,
    group: { frameName: context.frameName },
    frameBundlePath: "local/honor",
    rarity: context.rarity ?? 0,
    level: context.level,
    rankAsset: createEventRankAsset(context.event, context.masterBundle, main),
    ...(context.characterStyle
      ? {
          characterStyle: {
            background: {
              bundlePath: `honor_background/${context.characterStyle.background}`,
              resourceName: main ? "degree_main.png" : "degree_sub.png"
            },
            word: main
              ? {
                  bundlePath: "honor_word",
                  resourceName: context.characterStyle.word
                }
              : null
          }
        }
      : {}),
    ...(context.medalTier > 0
      ? {
          medal: {
            bundlePath: "honor_medal/medal",
            resourceName: `icon_degree_medal${context.medalTier}`
          }
        }
      : {}),
    // The scroll ships in the same bundle as the Live MASTER body (GetAssetBundleName).
    ...(context.liveMaster
      ? {
          liveMaster: {
            scroll: context.bundle
              ? { bundlePath: `honor/${context.bundle}`, resourceName: "scroll.png" }
              : null,
            clearCount: context.clearCount
          }
        }
      : {})
  };
}

/**
 * A regular honor's main and sub degrees. Without `level`, the catalogue shows the level
 * whose rarity matches the honor (else the first); a player's honor passes the level they
 * hold, which also selects that level's rarity and Live Master art. `clearCount` is a Live
 * Master honor's mission progress, shown on its scroll when known.
 */
export function toCatalogueHonorDegree(
  honor: Honor,
  group: HonorGroupMetadata,
  level: number | null = null,
  clearCount: number | null = null,
  options?: HonorDegreeOptions
): CatalogueHonorDegree {
  const effective = getEffectiveHonorLevel(honor, isPositiveLevel(level) ? level : null);
  const rarity =
    normalizeHonorDegreeRarity(honor.honorRarity) ??
    normalizeHonorDegreeRarity(effective?.honorRarity);
  const type = group.honorType ?? honor.group?.honorType ?? honor.honorType;
  const liveMaster = LIVE_MASTER_MISSION_TYPES.has(honor.honorMissionType ?? "");
  const background =
    normalizeAssetBundleName(group.backgroundAssetBundleName) ??
    normalizeAssetBundleName(honor.group?.backgroundAssetBundleName);
  const masterBundle = normalizeAssetBundleName(honor.assetBundleName);
  const selectedLevelBundle = normalizeAssetBundleName(effective?.assetBundleName);
  const frameName =
    normalizeAssetBundleName(group.frameName) ?? normalizeAssetBundleName(honor.group?.frameName);
  const chapterRank = masterBundle !== null && /_cp\d+$/.test(masterBundle);
  const event = !liveMaster && type === "event" && (background !== null || chapterRank);
  const effectiveLevel = isPositiveLevel(level) ? level : (effective?.level ?? null);
  const groupId = options ? getCharacterHonorStyleGroupId(honor, group, options.region) : null;
  const styles =
    options?.cataloguePreview && groupId !== null
      ? getCharacterHonorStyleOptions(honor, group, options.region)
      : [];
  const styleSeq = (id: number | null | undefined): number => {
    if (groupId === null) return 1;
    if (options?.cataloguePreview) {
      return (
        styles.find((style) => style.id === id && style.requiredLevel <= (effectiveLevel ?? 0))
          ?.seq ?? 1
      );
    }
    // Equipped IDs already represent the player's unlocked choices.
    return (
      jpCharacterHonorStyles.find(({ seq }) => characterHonorStyleId(groupId, seq) === id)?.seq ?? 1
    );
  };
  const characterStyle =
    groupId !== null && rarity !== null
      ? {
          background: `honor_bg_style_${twoDigits(styleSeq(options?.backgroundId))}_${twoDigits(groupId)}`,
          word: `honor_word_${twoDigits(groupId)}_${twoDigits(styleSeq(options?.wordId))}_${twoDigits(rarity + 1)}`
        }
      : null;
  const medalTier =
    characterStyle && group.isMedalDisplayed !== false && isPositiveLevel(effectiveLevel)
      ? Math.min(9, Math.floor((effectiveLevel - 1) / 10))
      : 0;
  const context: HonorDegreeAdapterContext = {
    type,
    liveMaster,
    event,
    background,
    masterBundle,
    bundle: getHonorDegreeBundle(background, liveMaster, selectedLevelBundle, masterBundle),
    frameName,
    rarity,
    level: effectiveLevel,
    clearCount:
      clearCount ??
      (liveMaster && options?.cataloguePreview && effective?.level === effectiveLevel
        ? getLiveMasterPreview(honor, effective).count
        : null),
    characterStyle,
    medalTier
  };

  return {
    main: resolveHonorDegreeInput(context, true),
    sub: resolveHonorDegreeInput(context, false)
  };
}

const twoDigits = (value: number): string => String(value).padStart(2, "0");

const VIRTUAL_SINGER_UNIT = "piapro";

/**
 * The unit whose outfit a Virtual Singer wears in the unit view: the other side's unit
 * when it is a unit member, as the game resolves `*_unit_virtual_singer` view types. Null
 * when both sides are Virtual Singers, which keep their own outfit.
 */
export const getBondsHonorPartnerUnit = (honor: BondsHonor): string | null =>
  honor.units.find((unit) => unit?.unit && unit.unit !== VIRTUAL_SINGER_UNIT)?.unit ?? null;

/** Whether the Virtual Singer outfit option applies: a unit member with a Virtual Singer. */
export const hasBondsHonorOutfitOption = (honor: BondsHonor): boolean =>
  honor.configurableUnitVirtualSinger && getBondsHonorPartnerUnit(honor) !== null;

/**
 * A Bonds honor as a player shows it: the chosen word (the pair's default word, the
 * lowest seq, otherwise), at its first level, optionally with the sides swapped and a
 * Virtual Singer in the partner's unit outfit. Character art is keyed by character unit;
 * word textures carry the rarity + 1.
 */
export function toCatalogueBondsHonorDegree(
  honor: BondsHonor,
  view: BondsHonorView = defaultBondsHonorView,
  viewData: BondsHonorViewData | null = null,
  selectedLevel: number | null = null
): CatalogueHonorDegree {
  const rarity = normalizeHonorDegreeRarity(honor.honorRarity);
  const word = (
    (view.wordId === null ? undefined : honor.words.find((entry) => entry.id === view.wordId)) ??
    honor.words[0]
  )?.assetBundleName;
  const level =
    selectedLevel ?? honor.levels.find((entry) => isPositiveLevel(entry.level))?.level ?? null;
  const partnerUnit =
    view.unitVirtualSinger && hasBondsHonorOutfitOption(honor)
      ? getBondsHonorPartnerUnit(honor)
      : null;
  // A Virtual Singer in the unit view uses the character unit of their partner's unit.
  const artUnitId = (unit: BondsHonor["units"][number]): number | undefined =>
    partnerUnit && unit?.unit === VIRTUAL_SINGER_UNIT && unit.gameCharacterId !== null
      ? (viewData?.characterUnitIds[`${unit.gameCharacterId}:${partnerUnit}`] ?? unit.id)
      : unit?.id;
  const character = (unitId: number | undefined) =>
    unitId === undefined
      ? null
      : { bundlePath: "bonds_honor/character", resourceName: `chr_sd_${twoDigits(unitId)}_01` };
  const degree: HonorDegreeInput = {
    kind: "bonds",
    rarity,
    level,
    colors: [honor.units[0]?.colorCode, honor.units[1]?.colorCode],
    characters: [character(artUnitId(honor.units[0])), character(artUnitId(honor.units[1]))],
    word:
      word && rarity !== null
        ? { bundlePath: "bonds_honor/word", resourceName: `${word}_${twoDigits(rarity + 1)}` }
        : null,
    reverse: view.reverse
  };
  return { main: degree, sub: degree };
}
