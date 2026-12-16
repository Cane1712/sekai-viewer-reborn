import {
  HONOR_BONDS_LEVEL_X,
  HONOR_BONDS_SLICES,
  HONOR_LEVEL_X,
  getBondsCharacterRects,
  getBondsColorRect,
  getBondsSubWindowRects,
  getHonorEventRankRect,
  getHonorLevelIconCounts,
  getHonorLevelIconRect,
  getHonorMedalRect,
  getHonorRankMatchTierRect,
  getHonorSliceColumns,
  getHonorUniqueLevelRects,
  getHonorWidth,
  getLiveMasterDigitRects,
  getLiveMasterScrollRect,
  getLiveMasterStarCount,
  getLiveMasterStarRects,
  type HonorSliceSource
} from "@platform/image-composer";
import type {
  HonorDegreeAsset,
  HonorDegreeAssetResolver,
  HonorDegreeBondsBody,
  HonorDegreeBondsCharacter,
  HonorDegreeInput,
  HonorDegreeLayer,
  HonorDegreeLayout,
  HonorDegreePart,
  HonorDegreeSize,
  HonorDegreeSlicedImage,
  HonorDegreeSlot
} from "./honor-degree.types";

export const honorDegreeScales = { S: 0.7, M: 0.8, L: 1, LL: 1.2 } as const;

/** Verified local resource names for the six staged Bonds honor assets. */
export const bondsHonorLocalAssetResources = {
  bundlePath: "local/bonds-honor",
  backgroundBase: "degree_bgBase",
  backgroundColor: "degree_bgColor",
  backgroundTextureMain: "degree_bgTexture_main",
  backgroundTextureSub: "degree_bgTexture_sub",
  maskMain: "mask_degree_main",
  maskSub: "mask_degree_sub"
} as const;

/**
 * Verified local resource names for the staged Live Master assets: the lit (`star1`) and
 * unlit (`star2`) stars, and the clear-count digits `number_0`…`number_9` from the APK's
 * `HonorAtlas` sprite atlas.
 */
export const liveMasterLocalAssetResources = {
  bundlePath: "local/live-master",
  star1: "live_master_honor_star_1",
  star2: "live_master_honor_star_2",
  numberPrefix: "number_"
} as const;

/** Asset names used by the regular honor level indicator. */
export const honorDegreeLevelIconResources = {
  bundlePath: "local/honor",
  regular: "icon_degreeLv",
  upgraded: "icon_degreeLv6"
} as const;

export function normalizeHonorDegreeRarity(value: unknown): 0 | 1 | 2 | 3 | null {
  switch (value) {
    case "low":
    case 0:
      return 0;
    case "middle":
    case 1:
      return 1;
    case "high":
    case 2:
      return 2;
    case "highest":
    case 3:
      return 3;
    default:
      return null;
  }
}

function hasName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validLevel(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

type HonorDegreeRect = Pick<HonorDegreePart, "x" | "y" | "width" | "height">;
type HonorDegreeLayerAdder = (
  name: string,
  asset: HonorDegreeAsset | null | undefined,
  rect?: HonorDegreeRect
) => void;
type NormalHonorDegreeInput = Extract<HonorDegreeInput, { kind: "normal" }>;
type RankMatchHonorDegreeInput = Extract<HonorDegreeInput, { kind: "rank-match" }>;
type BondsHonorDegreeInput = Extract<HonorDegreeInput, { kind: "bonds" }>;

function validRect(rect: HonorDegreeRect): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function addHonorDegreePart(
  add: HonorDegreeLayerAdder,
  name: string,
  part: HonorDegreePart | null | undefined
): void {
  if (part) add(name, part, part);
}

/**
 * The event rank box for the game's texture sizes: the 150×78 `rank_main` in the main slot,
 * the 120×38 `rank_sub` in a sub slot (`UpdateRankView`). The SVG cannot read a texture's
 * size first; the composed picture places other sizes as the game does.
 */
function getEventRankOverlayRect(main: boolean): HonorDegreeRect {
  return main ? getHonorEventRankRect(true, 150, 78) : getHonorEventRankRect(false, 120, 38);
}

export function getChapterRankAssetBundleName(honor: NormalHonorDegreeInput): string | null {
  if (hasName(honor.assetBundleName) && /_cp\d+$/.test(honor.assetBundleName)) {
    return honor.assetBundleName;
  }

  const rankBundleName = honor.rankAsset?.bundlePath.split("/").at(-1);
  return hasName(rankBundleName) && /_cp\d+$/.test(rankBundleName) ? rankBundleName : null;
}

function getFrameResourceName(main: boolean, rarity: number): string {
  return `frame_degree_${main ? "m" : "s"}_${rarity + 1}`;
}

function addRankMatchHonorDegreeLayers(
  honor: RankMatchHonorDegreeInput,
  main: boolean,
  variant: "main" | "sub",
  add: HonorDegreeLayerAdder
): void {
  const background = honor.backgroundAssetBundleName ?? honor.assetBundleName;
  if (hasName(background)) {
    add("body", {
      bundlePath: `rank_live/honor/${background}`,
      resourceName: `degree_${variant}.png`
    });
  }

  const rarity = normalizeHonorDegreeRarity(honor.rarity);
  if (hasName(honor.frameBundlePath) && rarity !== null) {
    add("frame", {
      bundlePath: honor.frameBundlePath,
      resourceName: getFrameResourceName(main, rarity)
    });
  }

  if (hasName(honor.assetBundleName)) {
    add(
      "rank",
      {
        bundlePath: `rank_live/honor/${honor.assetBundleName}`,
        resourceName: `${variant}.png`
      },
      getHonorRankMatchTierRect(main)
    );
  }
}

export function getNormalHonorFrameBundlePath(honor: NormalHonorDegreeInput): string | null {
  const rarity = normalizeHonorDegreeRarity(honor.rarity);
  const isChapterHonor = getChapterRankAssetBundleName(honor) !== null;

  if (honor.honorType === "birthday") {
    const frameName = honor.group?.frameName;
    if (hasName(frameName)) return `honor_frame/${frameName}`;
    return "local/honor";
  }

  const frameName = honor.group?.frameName;
  if (isChapterHonor && (rarity === 2 || rarity === 3) && hasName(frameName)) {
    return `honor_frame/${frameName}`;
  }

  return "local/honor";
}

function addBirthdayHonorDegreeLevelLayers(
  level: number,
  rarity: number | null,
  frameBundlePath: string | null,
  main: boolean,
  add: HonorDegreeLayerAdder
): void {
  if (rarity === null || !frameBundlePath) return;

  getHonorUniqueLevelRects(main, level).forEach((rect, index) => {
    add(
      `birthday-level-${index}`,
      {
        bundlePath: frameBundlePath,
        resourceName: `frame_degree_level_${rarity + 1}`
      },
      rect
    );
  });
}

function getBirthdayHonorFrameBundlePath(
  honor: NormalHonorDegreeInput,
  frameBundlePath: string | null
): string | null {
  const frameName = honor.group?.frameName;
  if (hasName(frameName)) return `honor_frame/${frameName}`;

  return frameBundlePath;
}

function addHonorDegreeLevelIcons(
  name: string,
  resourceName: string,
  count: number,
  x: number,
  add: HonorDegreeLayerAdder
): void {
  for (let index = 0; index < count; index++) {
    add(
      `${name}-${index}`,
      { bundlePath: honorDegreeLevelIconResources.bundlePath, resourceName },
      getHonorLevelIconRect(x, index)
    );
  }
}

/** The level star row: 16×16 icons from x 51 (bonds honors 50), the same in every slot. */
function addRegularHonorDegreeLevelLayers(
  level: number,
  add: HonorDegreeLayerAdder,
  x = HONOR_LEVEL_X
): void {
  const iconCounts = getHonorLevelIconCounts(level);
  if (!iconCounts) return;

  addHonorDegreeLevelIcons(
    "level",
    honorDegreeLevelIconResources.regular,
    iconCounts.regular,
    x,
    add
  );
  addHonorDegreeLevelIcons(
    "level-upgraded",
    honorDegreeLevelIconResources.upgraded,
    iconCounts.upgraded,
    x,
    add
  );
}

function addNormalHonorLevelLayers(
  honor: NormalHonorDegreeInput,
  main: boolean,
  rarity: number | null,
  frameBundlePath: string | null,
  add: HonorDegreeLayerAdder
): void {
  if (!validLevel(honor.level)) return;

  if (honor.honorType === "birthday") {
    addBirthdayHonorDegreeLevelLayers(
      honor.level,
      rarity,
      getBirthdayHonorFrameBundlePath(honor, frameBundlePath),
      main,
      add
    );
  } else if (honor.honorType !== "live-master") {
    addRegularHonorDegreeLevelLayers(honor.level, add);
  }
}

function addEventRankLayer(
  honor: NormalHonorDegreeInput,
  main: boolean,
  add: HonorDegreeLayerAdder
): void {
  const chapterBundleName = getChapterRankAssetBundleName(honor);
  if (chapterBundleName) {
    add(
      "rank",
      honor.rankAsset ?? {
        bundlePath: `honor/${chapterBundleName}`,
        resourceName: `rank_${main ? "main" : "sub"}.png`
      }
    );
  } else {
    add("rank", honor.rankAsset, getEventRankOverlayRect(main));
  }
}

/** Levels, then the Live MASTER parts: the game's `levels`, `uniqueLevels`, `liveMasterParts`. */
function addNormalHonorDetailLayers(
  honor: NormalHonorDegreeInput,
  main: boolean,
  rarity: number | null,
  frameBundlePath: string | null,
  add: HonorDegreeLayerAdder,
  addPart: (name: string, part: HonorDegreePart | null | undefined) => void
): void {
  if (honor.honorType !== "event") {
    addNormalHonorLevelLayers(honor, main, rarity, frameBundlePath, add);
  }

  if (honor.honorType === "live-master") {
    if (honor.liveMaster) addLiveMasterLayers(honor, honor.liveMaster, main, add);
    honor.liveMasterParts?.forEach((part, index) => addPart(`live-master-${index}`, part));
  }
}

// UIPartsLiveMasterHonorLevel (jp-6.7.0 prefab 267c4c67…, SVG templates §3.5): the scroll in
// both slots, ten stars in the main slot only, and the clear count on the scroll's ribbon.
function addLiveMasterLayers(
  honor: NormalHonorDegreeInput,
  liveMaster: NonNullable<NormalHonorDegreeInput["liveMaster"]>,
  main: boolean,
  add: HonorDegreeLayerAdder
): void {
  add("live-master-scroll", liveMaster.scroll, getLiveMasterScrollRect(main));

  // The main slot shows every unlit star and the lit ones over them; the sub slot hides both.
  if (main && validLevel(honor.level)) {
    const lit = getLiveMasterStarCount(honor.level);
    const { bundlePath, star1, star2 } = liveMasterLocalAssetResources;
    getLiveMasterStarRects().forEach((rect, index) => {
      add(`live-master-star-off-${index}`, { bundlePath, resourceName: star2 }, rect);
      if (index < lit)
        add(`live-master-star-on-${index}`, { bundlePath, resourceName: star1 }, rect);
    });
  }

  const clearCount = liveMaster.clearCount;
  if (typeof clearCount !== "number" || !Number.isSafeInteger(clearCount) || clearCount < 0) {
    return;
  }
  getLiveMasterDigitRects(main, clearCount).forEach(({ digit, rect }, index) => {
    add(
      `live-master-digit-${index}`,
      {
        bundlePath: liveMasterLocalAssetResources.bundlePath,
        resourceName: `${liveMasterLocalAssetResources.numberPrefix}${digit}`
      },
      rect
    );
  });
}

function addNormalHonorDegreeLayers(
  honor: NormalHonorDegreeInput,
  main: boolean,
  variant: "main" | "sub",
  add: HonorDegreeLayerAdder,
  addPart: (name: string, part: HonorDegreePart | null | undefined) => void
): void {
  if (honor.characterStyle) {
    add("body", honor.characterStyle.background);
  } else if (hasName(honor.assetBundleName)) {
    add("body", {
      bundlePath: `honor/${honor.assetBundleName}`,
      resourceName: `degree_${variant}.png`
    });
  }

  const rarity = normalizeHonorDegreeRarity(honor.rarity);
  const frameBundlePath = getNormalHonorFrameBundlePath(honor);
  if (rarity !== null && frameBundlePath) {
    add("frame", {
      bundlePath: frameBundlePath,
      resourceName: getFrameResourceName(main, rarity)
    });
  }

  // jp-7.0.0 sibling order: rank, word, medal, then the levels and Live MASTER parts.
  if (honor.honorType === "event") addEventRankLayer(honor, main, add);
  if (main) add("word", honor.characterStyle?.word);
  add("medal", honor.medal, getHonorMedalRect(main));
  addNormalHonorDetailLayers(honor, main, rarity, frameBundlePath, add, addPart);
}

type BondsSliceSource = HonorSliceSource & { readonly resourceName: string };

const bondsBackgroundBase: BondsSliceSource = {
  resourceName: bondsHonorLocalAssetResources.backgroundBase,
  ...HONOR_BONDS_SLICES.backgroundBase
};
const bondsBackgroundColor: BondsSliceSource = {
  resourceName: bondsHonorLocalAssetResources.backgroundColor,
  ...HONOR_BONDS_SLICES.backgroundColor
};
const bondsMaskMain: BondsSliceSource = {
  resourceName: bondsHonorLocalAssetResources.maskMain,
  ...HONOR_BONDS_SLICES.maskMain
};
const bondsMaskSub: BondsSliceSource = {
  resourceName: bondsHonorLocalAssetResources.maskSub,
  ...HONOR_BONDS_SLICES.maskSub
};

/**
 * Unity draws a Sliced image with its left/right borders at native width and the
 * centre stretched; when the rect is narrower than both borders it scales the
 * borders down. A zero-width centre stretches the seam column.
 */
function buildSlicedImage(
  href: string,
  source: BondsSliceSource,
  rect: HonorDegreeRect
): HonorDegreeSlicedImage {
  const columns = getHonorSliceColumns(source, rect);
  return {
    href,
    sourceWidth: source.width,
    sourceHeight: source.height,
    y: rect.y,
    height: rect.height,
    columns
  };
}

function resolveBondsLocal(
  resolveAsset: HonorDegreeAssetResolver,
  resourceName: string
): string | null {
  const href = resolveAsset(bondsHonorLocalAssetResources.bundlePath, resourceName);
  return hasName(href) ? href : null;
}

function resolveBondsSliced(
  resolveAsset: HonorDegreeAssetResolver,
  source: BondsSliceSource,
  rect: HonorDegreeRect
): HonorDegreeSlicedImage | null {
  const href = resolveBondsLocal(resolveAsset, source.resourceName);
  return href ? buildSlicedImage(href, source, rect) : null;
}

function resolveHonorAsset(
  resolveAsset: HonorDegreeAssetResolver,
  asset: HonorDegreeAsset | null | undefined
): string | null {
  if (!asset || !hasName(asset.bundlePath) || !hasName(asset.resourceName)) return null;
  const href = resolveAsset(asset.bundlePath, asset.resourceName);
  return hasName(href) ? href : null;
}

function buildBondsCharacters(
  honor: BondsHonorDegreeInput,
  main: boolean,
  resolveAsset: HonorDegreeAssetResolver
): HonorDegreeBondsCharacter[] {
  const [first, second] = honor.reverse
    ? [honor.characters[1], honor.characters[0]]
    : [honor.characters[0], honor.characters[1]];
  const rects = getBondsCharacterRects(main);
  const windows = getBondsSubWindowRects();

  const sides = [
    { asset: first, rect: rects[0], window: windows[0] },
    { asset: second, rect: rects[1], window: windows[1], rotate: 180 as const }
  ];
  return sides.flatMap((side) => {
    const href = resolveHonorAsset(resolveAsset, side.asset);
    if (!href) return [];
    const window = main ? null : resolveBondsSliced(resolveAsset, bondsMaskSub, side.window);
    return [
      {
        href,
        ...side.rect,
        window: window && side.rotate ? { ...window, rotate: side.rotate } : window
      }
    ];
  });
}

function buildBondsHonorDegreeBody(
  honor: BondsHonorDegreeInput,
  main: boolean,
  resolveAsset: HonorDegreeAssetResolver
): HonorDegreeBondsBody {
  const root = { x: 0, y: 0, width: getHonorWidth(main), height: 80 };
  const [firstColor, secondColor] = honor.reverse
    ? [honor.colors[1], honor.colors[0]]
    : [honor.colors[0], honor.colors[1]];
  const backgrounds = [
    { source: bondsBackgroundBase, rect: root, color: secondColor },
    { source: bondsBackgroundColor, rect: getBondsColorRect(main), color: firstColor }
  ].flatMap(({ source, rect, color }) => {
    const image = resolveBondsSliced(resolveAsset, source, rect);
    return image ? [{ image, color: hasName(color) ? color : "#ffffff" }] : [];
  });

  return {
    backgrounds,
    pattern: resolveBondsLocal(
      resolveAsset,
      main
        ? bondsHonorLocalAssetResources.backgroundTextureMain
        : bondsHonorLocalAssetResources.backgroundTextureSub
    ),
    characterMask: resolveBondsSliced(resolveAsset, bondsMaskMain, root),
    characters: buildBondsCharacters(honor, main, resolveAsset)
  };
}

/** Frame, word, medal and level icons: drawn over the Bonds body in that order (jp-7.0.0). */
function addBondsHonorDegreeLayers(
  honor: BondsHonorDegreeInput,
  main: boolean,
  add: HonorDegreeLayerAdder
): void {
  const rarity = normalizeHonorDegreeRarity(honor.rarity);
  if (rarity !== null) {
    add("frame", { bundlePath: "local/honor", resourceName: getFrameResourceName(main, rarity) });
  }
  if (main) add("word", honor.word);
  add("medal", honor.medal, getHonorMedalRect(main));
  if (validLevel(honor.level)) {
    addRegularHonorDegreeLevelLayers(honor.level, add, HONOR_BONDS_LEVEL_X);
  }
}

/**
 * Regular honors show up to five base icons. Levels 6–10 replace the first
 * slots with the upgraded icon, so the upgraded icons are emitted after the
 * base icons and paint over the matching positions. Higher levels repeat this
 * ten-level cycle.
 */
export const getHonorDegreeLevelIconCounts = getHonorLevelIconCounts;

/** Pure layout builder. All asset resolution is synchronous and caller-owned. */
export function buildHonorDegreeLayout(
  honor: HonorDegreeInput | null | undefined,
  resolveAsset: HonorDegreeAssetResolver,
  slot: HonorDegreeSlot = "main",
  size: HonorDegreeSize = "L"
): HonorDegreeLayout {
  const main = slot === "main";
  const width = getHonorWidth(main) as 180 | 380;
  const layers: HonorDegreeLayer[] = [];
  const root = { x: 0, y: 0, width, height: 80 };
  const add: HonorDegreeLayerAdder = (name, asset, rect) => {
    if (!asset || !hasName(asset.bundlePath) || !hasName(asset.resourceName)) return;
    const targetRect = rect ?? root;
    if (!validRect(targetRect)) return;
    const href = resolveAsset(asset.bundlePath, asset.resourceName);
    if (!hasName(href)) return;

    layers.push({
      name,
      href,
      x: targetRect.x,
      y: targetRect.y,
      width: targetRect.width,
      height: targetRect.height,
      // Trimmed frame textures (jp-6.7.0 incoming: frame_degree_m_1 364×80,
      // s_1 164×80) belong centred in the full slot; stretching them pulls the
      // ring outside the body's edge and leaves a gap. Bonds words are full
      // 380×80 canvases, a few authored a pixel or two narrower.
      ...(name === "frame" || name === "word" || name === "medal"
        ? { fit: "contain" as const }
        : {})
    });
  };
  const addPart = (name: string, part: HonorDegreePart | null | undefined): void =>
    addHonorDegreePart(add, name, part);
  const variant = main ? "main" : "sub";

  let bonds: HonorDegreeBondsBody | null = null;
  if (honor?.kind === "bonds") {
    bonds = buildBondsHonorDegreeBody(honor, main, resolveAsset);
    addBondsHonorDegreeLayers(honor, main, add);
  } else if (honor?.kind === "rank-match") {
    addRankMatchHonorDegreeLayers(honor, main, variant, add);
  } else if (honor?.kind === "normal") {
    addNormalHonorDegreeLayers(honor, main, variant, add, addPart);
  }
  return {
    width,
    height: 80,
    bonds,
    layers,
    scale: Object.hasOwn(honorDegreeScales, size) ? honorDegreeScales[size] : 1
  };
}

/** Every image a layout draws, once each: the Bonds masks, pattern and characters, then the layers. */
export function getHonorDegreeImageHrefs(layout: HonorDegreeLayout): string[] {
  const hrefs = new Set<string>();
  if (layout.bonds) {
    for (const background of layout.bonds.backgrounds) hrefs.add(background.image.href);
    if (layout.bonds.pattern) hrefs.add(layout.bonds.pattern);
    if (layout.bonds.characterMask) hrefs.add(layout.bonds.characterMask.href);
    for (const character of layout.bonds.characters) {
      hrefs.add(character.href);
      if (character.window) hrefs.add(character.window.href);
    }
  }
  for (const layer of layout.layers) hrefs.add(layer.href);
  return [...hrefs];
}

// Images that have already loaded or failed in this browser, so a title drawn again (a
// reopened dialog, a list scrolled back) shows at once. Only the browser writes to it.
const settledHonorDegreeImages = new Set<string>();

export function areHonorDegreeImagesSettled(hrefs: readonly string[]): boolean {
  return hrefs.every((href) => settledHonorDegreeImages.has(href));
}

function preloadHonorDegreeImage(href: string): Promise<void> {
  if (settledHonorDegreeImages.has(href)) return Promise.resolve();
  // Wait for load or error rather than decode(): decode() only settles once the page renders
  // a frame, so it can hang in a background tab.
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = image.onerror = () => {
      // A failed image settles too: the title shows what it has, and callers handle the error.
      settledHonorDegreeImages.add(href);
      resolve();
    };
    image.src = href;
  });
}

/**
 * Loads a layout's images in the browser, resolving once every one has loaded or failed.
 * The SVG's own `<image>` elements then draw them from the same cache.
 */
export function preloadHonorDegreeImages(hrefs: readonly string[]): Promise<void> {
  return Promise.all(hrefs.map(preloadHonorDegreeImage)).then(() => undefined);
}
