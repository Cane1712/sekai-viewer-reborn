// MySekai master data as the viewer shows it: materials, fixtures (furniture), the secret
// shop, photo frames and the music records' sound tracks. Every region has MySekai, but its
// pictures and sounds exist only on the JP asset bucket (same bundle names in every region),
// so the `*Path` helpers return bucket-relative paths meant for the JP bucket.
import { bool, num, obj, objs, str, type Json } from "./values.js";

const numbers = (value: unknown): number[] =>
  (Array.isArray(value) ? value : [])
    .map(num)
    .filter((item): item is number => item !== null && Number.isInteger(item));

const byId = <T extends { readonly id: number }>(items: readonly (T | null)[]): T[] =>
  items.filter((item): item is T => item !== null);

// ---- assets (JP bucket only) ----

/** A fixture's thumbnail; wallpapers and floors (`surface_appearance`) show their texture. */
export const mysekaiFixturePath = (fixture: {
  readonly assetBundleName: string | null;
  readonly fixtureType: string | null;
  readonly layoutType: string | null;
}): string | null => {
  const bundle = fixture.assetBundleName;
  if (!bundle) return null;
  return fixture.fixtureType === "surface_appearance" && fixture.layoutType
    ? `mysekai/thumbnail/surface_appearance/${bundle}/tex_${bundle}_${fixture.layoutType}_1.webp`
    : `mysekai/thumbnail/fixture/${bundle}_1.webp`;
};

export const mysekaiMaterialPath = (iconBundle: string | null): string | null =>
  iconBundle ? `mysekai/thumbnail/material/${iconBundle}.webp` : null;

export const mysekaiToolPath = (bundle: string | null): string | null =>
  bundle ? `mysekai/thumbnail/tool/${bundle}.webp` : null;

export const mysekaiPhotoFramePath = (bundle: string | null): string | null =>
  bundle ? `mysekai/photo_frame/preview/${bundle}.webp` : null;

/** A sound-track category's jacket. */
export const mysekaiSoundtrackJacketPath = (categoryBundle: string | null): string | null =>
  categoryBundle ? `mysekai/music_record_soundtrack/jacket/${categoryBundle}.webp` : null;

/** A sound track's audio: `{assetbundleName}/{assetbundleFileName}.mp3`. */
export const mysekaiSoundtrackAudioPath = (
  bundle: string | null,
  fileName: string | null
): string | null => {
  const file = fileName ?? bundle?.split("/").at(-1) ?? null;
  return bundle && file ? `${bundle}/${file}.mp3` : null;
};

// ---- materials ----

/** The game's material tabs: every type other than wood, mineral and plant is "other". */
export const mysekaiMaterialTabs = ["wood", "mineral", "plant", "other"] as const;
export type MysekaiMaterialTab = (typeof mysekaiMaterialTabs)[number];

export const mysekaiMaterialTab = (type: string | null): MysekaiMaterialTab =>
  type === "wood" || type === "mineral" || type === "plant" ? type : "other";

/** The number of `rarity_<n>`, or null. */
export const mysekaiRarity = (rarityType: string | null): number | null => {
  const match = /^rarity_(\d+)$/.exec(rarityType ?? "");
  return match ? Number(match[1]) : null;
};

export type MysekaiSite = { readonly id: number; readonly name: string };

export type MysekaiMaterial = {
  readonly id: number;
  readonly name: string;
  readonly description: string | null;
  /** `wood`, `mineral`, `plant`, `junk`, `tone`, `game_character`, `birthday_party`. */
  readonly materialType: string | null;
  readonly rarity: number | null;
  readonly iconBundle: string | null;
  readonly seq: number | null;
  /** Where it is gathered. */
  readonly sites: MysekaiSite[];
  /** The characters a character material belongs to. */
  readonly characterIds: number[];
};

const toSite = (value: unknown): MysekaiSite | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  return raw && id !== null ? { id, name: str(raw.name) ?? "" } : null;
};

export const toMysekaiMaterial = (value: unknown): MysekaiMaterial | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    description: str(raw.description),
    materialType: str(raw.mysekaiMaterialType),
    rarity: mysekaiRarity(str(raw.mysekaiMaterialRarityType)),
    iconBundle: str(raw.iconAssetbundleName),
    seq: num(raw.seq),
    sites: byId(objs(raw.sites).map(toSite)),
    characterIds: numbers(raw.gameCharacterIds)
  };
};

/** A fixture as other records name it (a material's uses). */
export type MysekaiFixtureRef = {
  readonly id: number;
  readonly name: string;
  readonly fixtureType: string | null;
  readonly layoutType: string | null;
  readonly assetBundleName: string | null;
};

const toFixtureRef = (value: unknown): MysekaiFixtureRef | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    fixtureType: str(raw.mysekaiFixtureType),
    layoutType: str(raw.mysekaiSettableLayoutType),
    assetBundleName: str(raw.assetbundleName)
  };
};

export type MysekaiMaterialDetail = MysekaiMaterial & {
  /** The fixtures whose blueprint costs it, with how many each takes. */
  readonly usedBy: { readonly fixture: MysekaiFixtureRef; readonly quantity: number }[];
};

export const toMysekaiMaterialDetail = (value: unknown): MysekaiMaterialDetail | null => {
  const material = toMysekaiMaterial(value);
  if (!material) return null;
  return {
    ...material,
    usedBy: objs(obj(value)?.usedBy)
      .map((use) => ({ fixture: toFixtureRef(use.fixture), quantity: num(use.quantity) ?? 0 }))
      .filter(
        (use): use is { fixture: MysekaiFixtureRef; quantity: number } => use.fixture !== null
      )
  };
};

/** Materials of a tab (every tab for null) whose name contains the text, in the game's order. */
export const filterMysekaiMaterials = (
  materials: readonly MysekaiMaterial[],
  tab: MysekaiMaterialTab | null,
  q: string
): MysekaiMaterial[] => {
  const search = q.trim().toLowerCase();
  return materials
    .filter(
      (material) =>
        (tab === null || mysekaiMaterialTab(material.materialType) === tab) &&
        (search === "" || material.name.toLowerCase().includes(search))
    )
    .sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id) || a.id - b.id);
};

// ---- fixtures ----

export type MysekaiGridSize = {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
};

const toGridSize = (value: unknown): MysekaiGridSize | null => {
  const raw = obj(value);
  const width = num(raw?.width);
  const depth = num(raw?.depth);
  const height = num(raw?.height);
  return width === null || depth === null || height === null ? null : { width, depth, height };
};

export type MysekaiFixtureRow = MysekaiFixtureRef & {
  readonly mainGenreId: number | null;
  readonly subGenreId: number | null;
  readonly gridSize: MysekaiGridSize | null;
};

export const toMysekaiFixtureRow = (value: unknown): MysekaiFixtureRow | null => {
  const ref = toFixtureRef(value);
  const raw = obj(value);
  if (!ref || !raw) return null;
  return {
    ...ref,
    mainGenreId: num(raw.mysekaiFixtureMainGenreId),
    subGenreId: num(raw.mysekaiFixtureSubGenreId),
    gridSize: toGridSize(raw.gridSize)
  };
};

export type MysekaiGenre = { readonly id: number; readonly name: string };

const toGenre = (value: unknown): MysekaiGenre | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  return raw && id !== null ? { id, name: str(raw.name) ?? "" } : null;
};

/** `game_character` (`externalId` is the character), `unit`, `series` or `none`. */
export type MysekaiFixtureTag = {
  readonly id: number;
  readonly name: string;
  readonly tagType: string | null;
  readonly externalId: number | null;
};

const toTag = (value: unknown): MysekaiFixtureTag | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    tagType: str(raw.mysekaiFixtureTagType),
    externalId: num(raw.externalId)
  };
};

export type MysekaiMaterialCost = {
  readonly material: Pick<
    MysekaiMaterial,
    "id" | "name" | "materialType" | "rarity" | "iconBundle"
  >;
  readonly quantity: number;
};

const toMaterialCosts = (value: unknown): MysekaiMaterialCost[] =>
  objs(value)
    .map((cost) => ({ material: toMysekaiMaterial(cost.material), quantity: num(cost.quantity) }))
    .filter(
      (cost): cost is { material: MysekaiMaterial; quantity: number } =>
        cost.material !== null && cost.quantity !== null
    )
    .map(({ material, quantity }) => ({
      material: {
        id: material.id,
        name: material.name,
        materialType: material.materialType,
        rarity: material.rarity,
        iconBundle: material.iconBundle
      },
      quantity
    }));

export type MysekaiBlueprint = {
  /** It can be copied with a sketch. */
  readonly sketchable: boolean;
  /** Obtained by converting another blueprint. */
  readonly byConvert: boolean;
  readonly craftLimit: number | null;
  readonly costs: MysekaiMaterialCost[];
};

export type MysekaiFixtureDetail = MysekaiFixtureRow & {
  readonly flavorText: string | null;
  /** `any`, `home` (the outdoor site) or `room`. */
  readonly siteType: string | null;
  readonly mainGenre: MysekaiGenre | null;
  readonly subGenre: MysekaiGenre | null;
  readonly tags: MysekaiFixtureTag[];
  /** Null when it is not crafted from a blueprint. */
  readonly blueprint: MysekaiBlueprint | null;
  readonly disassembly: MysekaiMaterialCost[];
  /** The characters it raises, and by how much (the unit of `rate` is not verified). */
  readonly characterBonus: { readonly characterIds: number[]; readonly rate: number | null } | null;
  /** Its own color, then its other colors (`#rrggbb`). */
  readonly colors: string[];
};

export const toMysekaiFixtureDetail = (value: unknown): MysekaiFixtureDetail | null => {
  const row = toMysekaiFixtureRow(value);
  const raw = obj(value);
  if (!row || !raw) return null;
  const blueprint = obj(raw.blueprint);
  const bonus = obj(raw.characterBonus);
  const bonusIds = numbers(bonus?.gameCharacterIds);
  return {
    ...row,
    flavorText: str(raw.flavorText),
    siteType: str(raw.mysekaiSettableSiteType),
    mainGenre: toGenre(raw.mainGenre),
    subGenre: toGenre(raw.subGenre),
    tags: byId(objs(raw.tags).map(toTag)),
    blueprint: blueprint
      ? {
          sketchable: bool(blueprint.isEnableSketch),
          byConvert: bool(blueprint.isObtainedByConvert),
          craftLimit: num(blueprint.craftCountLimit),
          costs: toMaterialCosts(blueprint.materialCosts)
        }
      : null,
    disassembly: toMaterialCosts(raw.disassembleMaterials),
    characterBonus:
      bonusIds.length > 0 ? { characterIds: bonusIds, rate: num(bonus?.bonusRate) } : null,
    colors: [str(raw.colorCode), ...objs(raw.anotherColors).map((color) => str(color.colorCode))]
      .filter((color): color is string => color !== null)
      .filter((color, index, all) => all.indexOf(color) === index)
  };
};

export type MysekaiFixtureFilters = {
  readonly mainGenres: (MysekaiGenre & { readonly subGenres: MysekaiGenre[] })[];
  /** Series, unit and character tags; `none` tags (a fixture's own name) are left out. */
  readonly tags: MysekaiFixtureTag[];
};

export const toMysekaiFixtureFilters = (value: unknown): MysekaiFixtureFilters => {
  const raw = obj(value);
  return {
    mainGenres: objs(raw?.mainGenres)
      .map((genre) => {
        const main = toGenre(genre);
        return main && { ...main, subGenres: byId(objs(genre.subGenres).map(toGenre)) };
      })
      .filter((genre): genre is MysekaiGenre & { subGenres: MysekaiGenre[] } => genre !== null),
    tags: byId(objs(raw?.tags).map(toTag)).filter(
      (tag) =>
        tag.tagType === "series" || tag.tagType === "unit" || tag.tagType === "game_character"
    )
  };
};

// ---- the secret shop ----

export type MysekaiShopResource = {
  /** `mysekai_material` or `mysekai_tool`. */
  readonly resourceType: string;
  readonly resourceId: number | null;
  readonly quantity: number;
  readonly name: string | null;
  readonly assetBundleName: string | null;
  readonly rarity: number | null;
};

/** A count per World Pass, no limit, or null for a limit this viewer does not know. */
export type MysekaiShopLimit = { readonly perPass: number } | "none" | null;

export type MysekaiShopItem = {
  readonly id: number;
  readonly seq: number | null;
  /** `material` or `tool`. */
  readonly shopType: string | null;
  readonly limit: MysekaiShopLimit;
  readonly costs: { readonly resourceType: string; readonly quantity: number }[];
  readonly resources: MysekaiShopResource[];
};

const toShopLimit = (raw: Json): MysekaiShopLimit => {
  const type = str(raw.mysekaiShopExchangeLimitType);
  if (type === "none") return "none";
  const count = num(raw.mysekaiShopExchangeLimitValue);
  return type === "limited_per_mysekai_colorful_pass" && count !== null && count > 0
    ? { perPass: count }
    : null;
};

export const toMysekaiShopItem = (value: unknown): MysekaiShopItem | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    seq: num(raw.seq),
    shopType: str(raw.mysekaiShopType),
    limit: toShopLimit(raw),
    costs: objs(raw.costs)
      .map((cost) => ({ resourceType: str(cost.resourceType) ?? "", quantity: num(cost.quantity) }))
      .filter(
        (cost): cost is { resourceType: string; quantity: number } =>
          cost.resourceType !== "" && cost.quantity !== null
      ),
    resources: objs(raw.resources)
      .map((resource) => ({
        resourceType: str(resource.resourceType) ?? "",
        resourceId: num(resource.resourceId),
        quantity: num(resource.resourceQuantity) ?? 1,
        name: str(resource.name),
        assetBundleName: str(resource.assetbundleName),
        rarity: mysekaiRarity(str(resource.mysekaiMaterialRarityType))
      }))
      .filter((resource) => resource.resourceType !== "")
  };
};

/** The icon path of a shop resource (JP bucket). */
export const mysekaiResourcePath = (resource: {
  readonly resourceType: string;
  readonly assetBundleName: string | null;
}): string | null =>
  resource.resourceType === "mysekai_tool"
    ? mysekaiToolPath(resource.assetBundleName)
    : resource.resourceType === "mysekai_material"
      ? mysekaiMaterialPath(resource.assetBundleName)
      : null;

// ---- photo frames ----

export type MysekaiPhotoFrame = {
  readonly id: number;
  readonly seq: number | null;
  readonly name: string;
  readonly description: string | null;
  readonly assetBundleName: string | null;
};

export const toMysekaiPhotoFrame = (value: unknown): MysekaiPhotoFrame | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const name = str(raw.name) ?? "";
  const description = str(raw.description);
  return {
    id,
    seq: num(raw.seq),
    name,
    // Most frames repeat their name as the description.
    description: description === name ? null : description,
    assetBundleName: str(raw.assetbundleName)
  };
};

// ---- sound tracks ----

export type MysekaiSoundtrack = {
  /** The music record's ID. */
  readonly id: number;
  readonly trackId: number;
  readonly title: string;
  readonly categoryId: number | null;
  readonly audioPath: string | null;
};

/** A music record of the `music_sound_track` type; other records (songs) are null. */
export const toMysekaiSoundtrack = (value: unknown): MysekaiSoundtrack | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  const track = obj(raw?.soundTrack);
  const trackId = num(track?.id);
  if (!raw || !track || id === null || trackId === null) return null;
  if (str(raw.mysekaiMusicTrackType) !== "music_sound_track") return null;
  return {
    id,
    trackId,
    title: str(track.title) ?? "",
    categoryId: num(track.musicSoundTrackCategoryId),
    audioPath: mysekaiSoundtrackAudioPath(
      str(track.assetbundleName),
      str(track.assetbundleFileName)
    )
  };
};

export type MysekaiSoundtrackCategory = {
  readonly id: number;
  readonly name: string;
  readonly jacketPath: string | null;
};

export const toMysekaiSoundtrackCategories = (value: unknown): MysekaiSoundtrackCategory[] =>
  byId(
    objs(obj(value)?.soundTrackCategories).map((category) => {
      const id = num(category.id);
      return id === null
        ? null
        : {
            id,
            name: str(category.name) ?? "",
            jacketPath: mysekaiSoundtrackJacketPath(str(category.assetbundleName))
          };
    })
  );
