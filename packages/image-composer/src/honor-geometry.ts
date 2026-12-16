/**
 * Where the game draws each part of an honor (title bar), in the pixels of its slot root: 380×80
 * for the main slot and an independent 180×80 root for a sub slot, y pointing down. The ui-shell
 * `HonorDegree` SVG and the composed honor pictures (`honor.ts`) both take their boxes from here.
 * Sources: `pjsk-apk-reverse` `jp-6.7.0-honor-svg-templates.md` (§3, prefab and disassembly
 * measurements) and `jp-7.0.0-honor-new-layers.md` (word and medal); the bonds geometry is the
 * workspace `docs/game-data-knowledge/assets.md` honor section, checked against a game screenshot.
 */
import { getSliceColumns, type LayerSlice, type SliceColumn } from "./layout";

export type HonorRect = Readonly<{ x: number; y: number; width: number; height: number }>;

export const HONOR_HEIGHT = 80;
export const HONOR_MAIN_WIDTH = 380;
export const HONOR_SUB_WIDTH = 180;

/** `GetSlotSize`: the main slot is 380 wide, a sub slot an independent 180-wide root. */
export const getHonorWidth = (main: boolean): number => (main ? HONOR_MAIN_WIDTH : HONOR_SUB_WIDTH);

export const getHonorRootRect = (main: boolean): HonorRect => ({
  x: 0,
  y: 0,
  width: getHonorWidth(main),
  height: HONOR_HEIGHT
});

/**
 * `UpdateRankView` sets the event rank texture to its native size, centred on the root, then
 * moves it by sprite width: a 150-wide `rank_main` by (75, 0), a 120-wide `rank_sub` 21 down; any
 * other width (World Link chapter ranks are whole 380×80 and 180×80 canvases) stays centred.
 */
export const HONOR_EVENT_RANK_OFFSETS = Object.freeze([
  Object.freeze({ width: 150, dx: 75, dy: 0 }),
  Object.freeze({ width: 120, dx: 0, dy: 21 })
]);

/** The box of an event rank texture of `width`×`height` in a slot. */
export const getHonorEventRankRect = (main: boolean, width: number, height: number): HonorRect => {
  const offset = HONOR_EVENT_RANK_OFFSETS.find((entry) => entry.width === width);
  return {
    x: getHonorWidth(main) / 2 + (offset?.dx ?? 0) - width / 2,
    y: HONOR_HEIGHT / 2 + (offset?.dy ?? 0) - height / 2,
    width,
    height
  };
};

/** Rank Match tier: `main_rank` 180×78 on the right edge; `sub_rank` 158×40 at the bottom centre. */
export const getHonorRankMatchTierRect = (main: boolean): HonorRect =>
  main ? { x: 200, y: 1, width: 180, height: 78 } : { x: 11, y: 40, width: 158, height: 40 };

/** `UIPartsHonorMedal`: anchored top-left at (0, 0), 64×72 in the main slot, 52×58 in a sub slot. */
export const getHonorMedalRect = (main: boolean): HonorRect =>
  main ? { x: 0, y: 0, width: 64, height: 72 } : { x: 0, y: 0, width: 52, height: 58 };

/** Level medal tiers: levels 11–20 show `icon_degree_medal1`, …, 91 and above `icon_degree_medal9`. */
export const HONOR_MEDAL_TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type HonorMedalTier = (typeof HONOR_MEDAL_TIERS)[number];

/** The medal tier of a level, or null for levels 1–10, which show none. */
export const getHonorMedalTier = (level: number): HonorMedalTier | null => {
  const tier = Math.min(9, Math.floor((level - 1) / 10));
  return tier >= 1 ? (tier as HonorMedalTier) : null;
};

/**
 * The level star row (`levels`, anchored (59, 8) from the bottom left; bonds honors (58, 8)): five
 * 16×16 icons centred 16 apart on y 72, the same in the main and the sub root.
 */
export const HONOR_LEVEL_ICON_SIZE = 16;
export const HONOR_LEVEL_ICON_Y = 64;
export const HONOR_LEVEL_X = 51;
export const HONOR_BONDS_LEVEL_X = 50;

/**
 * Regular honors show up to five base icons. Levels 6–10 replace the first slots with the
 * upgraded icon, drawn after the base icons over the same places. Higher levels repeat this
 * ten-level cycle.
 */
export const getHonorLevelIconCounts = (
  level: number
): { readonly regular: number; readonly upgraded: number } | null => {
  if (!Number.isSafeInteger(level) || level <= 0) return null;
  const cycleLevel = ((level - 1) % 10) + 1;
  return { regular: Math.min(5, cycleLevel), upgraded: Math.max(0, cycleLevel - 5) };
};

export const getHonorLevelIconRect = (x: number, index: number): HonorRect => ({
  x: x + HONOR_LEVEL_ICON_SIZE * index,
  y: HONOR_LEVEL_ICON_Y,
  width: HONOR_LEVEL_ICON_SIZE,
  height: HONOR_LEVEL_ICON_SIZE
});

/**
 * Birthday honors (`uniqueLevels`, 80×16 at the bottom centre): one 16×16
 * `frame_degree_level_{rarity}` per level, at most five.
 */
export const getHonorUniqueLevelRects = (main: boolean, level: number): HonorRect[] =>
  Array.from({ length: Math.min(5, level) }, (_, index) =>
    getHonorLevelIconRect(main ? 150 : 50, index)
  );

/**
 * Live MASTER (`UIPartsLiveMasterHonorLevel`): `SetSlot` puts the 100×78 part group at
 * (78.2, 1) in the main root or (0, 1) in a sub root, so its centre is (268.2, 39) or (90, 39).
 */
const getLiveMasterCentreX = (main: boolean): number => (main ? 268.2 : 90);
const LIVE_MASTER_CENTRE_Y = 39;

/** The 101×75 scroll at (0.5, −1) in the part group, in both slots. */
export const getLiveMasterScrollRect = (main: boolean): HonorRect => ({
  x: getLiveMasterCentreX(main) + 0.5 - 101 / 2,
  y: LIVE_MASTER_CENTRE_Y + 1 - 75 / 2,
  width: 101,
  height: 75
});

/** Star centres relative to the main root's centre, Unity y up; star 1 is at the bottom left. */
const LIVE_MASTER_STARS: readonly (readonly [number, number])[] = [
  [41.93, -29.17],
  [34.09, -17.24],
  [26.67, -3.22],
  [34.09, 11.3],
  [41.93, 25.2],
  [113.9, -29.17],
  [121.75, -16.75],
  [129.1, -3.22],
  [121.75, 11.3],
  [113.9, 25.2]
];
const LIVE_MASTER_STAR_SIZE = 18;

/** The ten 18×18 star boxes; only the main slot shows stars. */
export const getLiveMasterStarRects = (): HonorRect[] =>
  LIVE_MASTER_STARS.map(([x, y]) => ({
    x: HONOR_MAIN_WIDTH / 2 + x - LIVE_MASTER_STAR_SIZE / 2,
    y: HONOR_HEIGHT / 2 - y - LIVE_MASTER_STAR_SIZE / 2,
    width: LIVE_MASTER_STAR_SIZE,
    height: LIVE_MASTER_STAR_SIZE
  }));

/** Lit stars: `level % 10`, and all ten on every tenth level. */
export const getLiveMasterStarCount = (level: number): number =>
  level % 10 === 0 ? 10 : level % 10;

/**
 * `NumberView.UpdateNumber` with `OutOfDigitRangeView` 2: the low three digits. Below 1000 there
 * are no leading zeros; from 1000 on all three digits show (1005 draws "005", 1000 "000").
 */
export const getLiveMasterDigits = (clearCount: number): number[] => {
  const digits: number[] = [];
  let remaining = clearCount;
  for (let index = 0; index < 3; index++) {
    if (index > 0 && remaining === 0) break;
    digits.unshift(remaining % 10);
    remaining = Math.floor(remaining / 10);
  }
  return digits;
};

/**
 * `ClearCountNumbers`: 57.35×17.95 at (0.5, −21.01) in the part group, scale 0.891; its
 * horizontal layout centres the digits (16×22, 13×22 for "1"), top-aligned, −0.42 apart.
 */
const LIVE_MASTER_NUMBER = { width: 57.35, height: 17.95, scale: 0.891, spacing: -0.42 };

/** The clear count's digits and their boxes, in both slots. */
export const getLiveMasterDigitRects = (
  main: boolean,
  clearCount: number
): { digit: number; rect: HonorRect }[] => {
  const digits = getLiveMasterDigits(clearCount);
  const widths = digits.map((digit) => (digit === 1 ? 13 : 16));
  const { width, height, scale, spacing } = LIVE_MASTER_NUMBER;
  const contentWidth =
    widths.reduce((sum, digitWidth) => sum + digitWidth, 0) + spacing * (widths.length - 1);
  const centreX = getLiveMasterCentreX(main) + 0.5;
  const centreY = LIVE_MASTER_CENTRE_Y + 21.01;
  let localX = (width - contentWidth) / 2;
  return digits.map((digit, index) => {
    const digitWidth = widths[index]!;
    const rect = {
      x: centreX + (localX - width / 2) * scale,
      y: centreY - (height / 2) * scale,
      width: digitWidth * scale,
      height: 22 * scale
    };
    localX += digitWidth + spacing;
    return { digit, rect };
  });
};

/** A bundled bonds sprite drawn as a Unity `Sliced` image: its size and left/right borders. */
export type HonorSliceSource = Readonly<{ width: number; height: number } & LayerSlice>;

/**
 * Serialized sprite borders of the bonds sprites (UnityPy parse of jp-6.7.0
 * `UIPartsBondsHonorImage`); `Image.type` is `Sliced` for all four.
 */
export const HONOR_BONDS_SLICES = Object.freeze({
  backgroundBase: Object.freeze({ width: 104, height: 80, left: 52, right: 52 }),
  backgroundColor: Object.freeze({ width: 72, height: 80, left: 59, right: 7 }),
  maskMain: Object.freeze({ width: 380, height: 80, left: 187, right: 187 }),
  maskSub: Object.freeze({ width: 104, height: 80, left: 64, right: 21 })
});

/** The columns a sliced bonds sprite is drawn with into `rect`. */
export const getHonorSliceColumns = (source: HonorSliceSource, rect: HonorRect): SliceColumn[] =>
  getSliceColumns(source.width, source, rect.x, rect.width);

/** The left (first unit's) colour covers half the slot plus 3 (`SetSlot`: `sizeDelta.x * 0.5 + 3`). */
export const getBondsColorRect = (main: boolean): HonorRect => ({
  ...getHonorRootRect(main),
  width: getHonorWidth(main) / 2 + 3
});

/**
 * The 160×136 `chr_sd` canvases. The main slot draws them 1:1 with their bottom edge 12 below the
 * slot's; a sub slot scales them by 0.77 onto its bottom edge. The left one sits on the left edge,
 * the right one on the right edge (its window and the image are both turned 180°, which cancels).
 */
/**
 * A sub slot shows each character through a 103.5×80 `mask_degree_sub` window; the right window
 * is turned 180°, so it covers the right end.
 */
const BONDS_SUB_WINDOW = { left: 0.05, width: 103.5 };

const BONDS_CHARACTER_WIDTH = 160;
const BONDS_CHARACTER_HEIGHT = 136;
const BONDS_SUB_CHARACTER_SCALE = 0.77;

export const getBondsCharacterRects = (main: boolean): readonly [HonorRect, HonorRect] => {
  const scale = main ? 1 : BONDS_SUB_CHARACTER_SCALE;
  const width = BONDS_CHARACTER_WIDTH * scale;
  const height = BONDS_CHARACTER_HEIGHT * scale;
  const y = (main ? HONOR_HEIGHT + 12 : HONOR_HEIGHT) - height;
  return [
    { x: main ? 0 : BONDS_SUB_WINDOW.left, y, width, height },
    { x: getHonorWidth(main) - width, y, width, height }
  ];
};

export const getBondsSubWindowRects = (): readonly [HonorRect, HonorRect] => [
  { x: BONDS_SUB_WINDOW.left, y: 0, width: BONDS_SUB_WINDOW.width, height: HONOR_HEIGHT },
  {
    x: HONOR_SUB_WIDTH - BONDS_SUB_WINDOW.width,
    y: 0,
    width: BONDS_SUB_WINDOW.width,
    height: HONOR_HEIGHT
  }
];
