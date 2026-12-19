import type { Region } from "./regions.js";

/** The asset buckets of the storage host; a region's bucket holds its localized assets. */
export type AssetServer = Region | "comic" | "musicChart" | "live2d" | "best";

const buckets: Readonly<Record<AssetServer, string>> = {
  jp: "sekai-jp-assets",
  en: "sekai-en-assets",
  tw: "sekai-tc-assets",
  kr: "sekai-kr-assets",
  cn: "sekai-cn-assets",
  comic: "sekai-comics",
  musicChart: "sekai-music-charts",
  live2d: "sekai-live2d-assets",
  best: "sekai-best-assets"
};

// Trims slashes with a scan, not a backtracking regex.
const trimSlashes = (value: string | null | undefined): string => {
  const trimmed = value?.trim() ?? "";
  let start = 0;
  let end = trimmed.length;
  while (start < end && trimmed[start] === "/") start += 1;
  while (end > start && trimmed[end - 1] === "/") end -= 1;
  return trimmed.slice(start, end);
};

/** `value` without slashes at its end, in one pass (no backtracking regex). */
export const trimTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
};

/**
 * Music audio and jackets: a song on the JP server uses the JP assets, shared by every server;
 * a region-exclusive song uses its own region's bucket.
 */
export const musicAssetServer = (
  region: Region,
  availableRegions: readonly string[] | null | undefined
): AssetServer => (availableRegions?.includes("jp") ? "jp" : region);

const variant = (trained: boolean, normal = "normal"): string =>
  trained ? "after_training" : normal;

/**
 * Asset URL builders for a storage base such as `https://storage.sekai.best` or `/storage`.
 * Each returns null for an empty bundle name, so a missing asset never becomes a bucket URL.
 */
export const createAssetUrls = (base: string) => {
  const root = trimSlashes(base) === "" && base.startsWith("/") ? "" : trimTrailingSlashes(base);
  const url = (server: AssetServer, path: string): string =>
    `${root}/${buckets[server]}/${trimSlashes(path)}`;
  const named =
    (build: (bundle: string) => string) =>
    (bundle: string | null | undefined, server: AssetServer = "jp"): string | null => {
      const name = trimSlashes(bundle);
      return name ? url(server, build(name)) : null;
    };

  return {
    url,
    cardThumbnail: (
      bundle: string | null | undefined,
      trained: boolean,
      server: AssetServer = "jp"
    ) => named((name) => `thumbnail/chara/${name}_${variant(trained)}.webp`)(bundle, server),
    cardFull: (bundle: string | null | undefined, trained: boolean, server: AssetServer = "jp") =>
      named((name) => `character/member/${name}/card_${variant(trained)}.webp`)(bundle, server),
    cardCutout: (bundle: string | null | undefined, trained: boolean, server: AssetServer = "jp") =>
      named((name) => `character/member_cutout_trm/${name}/${variant(trained)}.webp`)(
        bundle,
        server
      ),
    /** The wide card art (940x530) of the gacha results and the pool. */
    cardSmall: (bundle: string | null | undefined, trained: boolean, server: AssetServer = "jp") =>
      named((name) => `character/member_small/${name}/card_${variant(trained)}.webp`)(
        bundle,
        server
      ),
    /** The deck cutout with its background (600x576); `cardCutout` is the transparent one. */
    cardDeckCutout: (
      bundle: string | null | undefined,
      trained: boolean,
      server: AssetServer = "jp"
    ) =>
      named((name) => `character/member_cutout/${name}/${variant(trained)}.webp`)(bundle, server),
    /** The gacha pull art; only some cards have it. */
    cardGachaArt: (
      bundle: string | null | undefined,
      trained: boolean,
      server: AssetServer = "jp"
    ) => named((name) => `character/member_gacha/${name}/${variant(trained)}.webp`)(bundle, server),
    cardGachaVoice: named((name) => `sound/gacha/get_voice/${name}/${name}.mp3`),
    eventBanner: named((name) => `home/banner/${name}/${name}.webp`),
    eventLogo: named((name) => `event/${name}/logo/logo.webp`),
    eventBackground: named((name) => `event/${name}/screen/bg.webp`),
    eventCharacter: named((name) => `event/${name}/screen/character.webp`),
    /** `jewel`, `coin`, `virtual_coin`…: the paid and free crystals share `jewel`. */
    commonMaterial: named((name) => `thumbnail/common_material/${name}.webp`),
    /** The game's total power mark (a microphone). */
    totalPower: (): string => url("jp", "thumbnail/total_power/total_power.webp"),
    gachaTicket: named((name) => `thumbnail/gacha_ticket/${name}.webp`),
    /** The game's pink "NEW!" from the gacha results (153x66; the same in every region). */
    gachaNewMark: (): string => url("jp", "effect_asset/gacha/textures/ui/tex_gacha_new_01.webp"),
    gachaLogo: named((name) => `gacha/${name}/logo/logo.webp`),
    gachaBanner: (gachaId: number | string, server: AssetServer = "jp") =>
      url(server, `home/banner/banner_gacha${gachaId}/banner_gacha${gachaId}.webp`),
    gachaBackground: (
      bundle: string | null | undefined,
      gachaId: number | string,
      server: AssetServer = "jp"
    ) => named((name) => `gacha/${name}/screen/texture/bg_gacha${gachaId}_1.webp`)(bundle, server),
    /** The background's other file name, for gachas without the `_1` one. */
    gachaBackgroundPlain: (
      bundle: string | null | undefined,
      gachaId: number | string,
      server: AssetServer = "jp"
    ) => named((name) => `gacha/${name}/screen/texture/bg_gacha${gachaId}.webp`)(bundle, server),
    musicJacket: named((name) => `music/jacket/${name}/${name}.webp`),
    musicPreview: named((name) => `music/short/${name}/${name}_short.mp3`),
    musicLong: named((name) => `music/long/${name}/${name}.mp3`),
    musicChart: (region: Region, musicId: number, difficulty: string) =>
      url("musicChart", `${region}/${String(musicId).padStart(4, "0")}/${difficulty}.png`),
    virtualLiveBanner: named((name) => `virtual_live/select/banner/${name}/${name}.webp`),
    stamp: named((name) => `stamp/${name}/${name}.webp`),
    comic: named((name) => `comic/one_frame/${name}.webp`),
    costumeThumbnail: named((name) => `thumbnail/costume/${name}.webp`),
    /** A character's portrait on the character select screen. */
    characterSelect: (characterId: number) =>
      url("jp", `character/character_select/chr_tl_${characterId}.webp`),
    /** A character's trimmed standing art. */
    characterTrim: (characterId: number) =>
      url("jp", `character/character_trim/chr_trim_${characterId}.webp`)
  };
};

export type AssetUrls = ReturnType<typeof createAssetUrls>;
