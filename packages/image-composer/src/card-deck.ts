import type { CardMasterRank } from "./card-landscape";
import {
  getStarCount,
  getStarLayerName,
  type CardAttribute,
  type CardRarity
} from "./card-thumbnail";
import {
  spriteLayer,
  type LayerColor,
  type PictureLayer,
  type PictureLayout,
  type PictureRegion
} from "./layout";
import { getLevelTextLayers } from "./level-text";

/**
 * The deck cards in the game's own layout: the 310×512 deck card (`DeckCard`, `cardFrame_M_*`)
 * and the 200×512 slim deck card (`DeckCardMVCell`, `cardFrame_MSlim_*`), both over the
 * `member_cutout` art.
 *
 * Numbers marked "game" were read from the JP 7.1.1 prefabs in one offline analysis (workspace
 * `docs/game-data-knowledge/assets.md`, "游戏内卡牌的呈现形式与图层") and not independently
 * re-checked. Numbers marked "site choice" are not known from the game and were chosen for these
 * pictures; change them freely, raising the kinds' composition versions.
 */

/** Game: the deck card is 310×512. */
export const CARD_DECK_WIDTH = 310;
export const CARD_DECK_HEIGHT = 512;
/** Game: the slim deck card is placed at 200×512 (its prefab's base is 268×512). */
export const CARD_DECK_SLIM_WIDTH = 200;

/**
 * Game: the `_64` attribute icon, 64×68 at (8, 0) on the deck card. The slim card's prefab only
 * places it at the top left; drawing it in the same box there is a site choice.
 */
export const CARD_DECK_ATTR_ICON = Object.freeze({ x: 8, y: 0, width: 64, height: 68 });

/**
 * Measured on the bundled `cardFrame_M_*` and `cardFrame_MSlim_*` sprites: their opaque bottom
 * band is the last 8 rows. The bottom row of icons keeps clear of it when there is no bar.
 */
export const CARD_DECK_FRAME_BOTTOM_BAND = 8;

/**
 * The parameter bar. Game: 310×56.39 along the card's bottom edge, under the frame, an opaque
 * `#444466` rectangle. Its text, `Lv.{level}` in white FOT-RodinNTLG Pro EB 28 (pre-drawn glyphs,
 * `src/level-text.ts`), fills a box from x 12.9 to 130.66, 46.82 tall and centred 28.895 above
 * the bottom edge, left-aligned and middle-aligned. The pen starts at the box's left edge, and
 * the baseline, 18.255 above the bottom edge, is computed from TextMeshPro's alignment rules (the
 * box's centre less half of the font's ascent less its descent, 30.8 − 4.2 at 35 points, scaled
 * to 28), not measured from a screenshot.
 */
export const CARD_DECK_LEVEL_BAR = Object.freeze({
  y: CARD_DECK_HEIGHT - 56.39,
  height: 56.39,
  color: Object.freeze({ r: 0x44, g: 0x44, b: 0x66, alpha: 1 }) satisfies LayerColor,
  textX: 12.9,
  baseline: CARD_DECK_HEIGHT - 18.255,
  textSize: 28
});

/**
 * Site choice: the rarity stars in one row from x 8 (the attribute icon's left edge) in 40-pixel
 * cells. The game draws the row but its cell size was not found.
 */
export const CARD_DECK_STAR = Object.freeze({ x: 8, size: 40, step: 40 });

/**
 * The master rank diamond. Game: `masterRank` drawn 88×88 at scale 0.95 at the bottom right (the
 * analysis did not tell the S from the L sprite; the bundled L sprite is drawn). Site choice: its
 * right edge 8 from the card's, like the attribute icon's left edge.
 */
export const CARD_DECK_MASTER_RANK = Object.freeze({ size: 88 * 0.95, right: 8 });

/**
 * Site choice: the bottom edge of the row of stars and master rank. With the bar it sits 4 above
 * the bar, as the game puts the stars above it; without the bar the row moves down to 8 above
 * the frame's bottom band.
 */
export const CARD_DECK_ROW_BOTTOM = Object.freeze({
  withLevel: CARD_DECK_LEVEL_BAR.y - 4,
  withoutLevel: CARD_DECK_HEIGHT - CARD_DECK_FRAME_BOTTOM_BAND - 8
});

/** Site choice: the levels the bar shows, the game's highest card level being 60. */
export const CARD_DECK_MAX_LEVEL = 60;

export const isCardDeckLevel = (value: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= CARD_DECK_MAX_LEVEL;

type DeckCardFields = Readonly<{
  /** The page's region: the art is read from the JP bucket, then from this region's. */
  region: PictureRegion;
  assetBundleName: string;
  /** The artwork state already resolved by the caller (`resolveCardTrained`). */
  trained: boolean;
  rarity: CardRarity;
  attr: CardAttribute;
}>;

export type CardDeckSpec = DeckCardFields &
  Readonly<{
    kind: "card-deck";
    /** The master rank diamond to draw, or null to draw none. */
    masterRank: CardMasterRank | null;
    /** The level the parameter bar shows (1–60), or null to draw no bar. */
    level: number | null;
  }>;

/**
 * The slim deck card shows what the game's does: the art, the frame and the attribute. A star row
 * (up to 168 wide) and the master rank (84) do not fit side by side in its 200 pixels, so it takes
 * neither, nor the level.
 */
export type CardDeckSlimSpec = DeckCardFields & Readonly<{ kind: "card-deck-slim" }>;

/** Bucket-relative key of a card's deck art (content-site `getCardCutoutAssetURL`). */
export const getCardDeckArtKey = (assetBundleName: string, trained: boolean): string =>
  `character/member_cutout/${assetBundleName}/${trained ? "after_training" : "normal"}.webp`;

const artLayer = (spec: DeckCardFields, width: number): PictureLayer => ({
  source: {
    kind: "remote",
    key: getCardDeckArtKey(spec.assetBundleName, spec.trained),
    regions: spec.region === "jp" ? ["jp"] : ["jp", spec.region]
  },
  x: 0,
  y: 0,
  width,
  height: CARD_DECK_HEIGHT,
  // Site choice: the art is cropped to the card around its centre.
  fit: "cover"
});

const attrLayer = (attr: CardAttribute): PictureLayer =>
  spriteLayer(
    `card-icons/icon_attribute_${attr}_64.png`,
    CARD_DECK_ATTR_ICON.x,
    CARD_DECK_ATTR_ICON.y,
    CARD_DECK_ATTR_ICON.width,
    CARD_DECK_ATTR_ICON.height
  );

/** Game: the deck card's level text, with two spaces before a one-digit level (`Lv.  7`). */
const getLevelText = (level: number): string => (level <= 9 ? `Lv.  ${level}` : `Lv.${level}`);

const levelLayers = (level: number): PictureLayer[] => {
  const { y, height, color, textX, baseline, textSize } = CARD_DECK_LEVEL_BAR;
  return [
    // The bar's exact fractional box.
    { source: { kind: "solid", color }, x: 0, y, width: CARD_DECK_WIDTH, height, fit: "fill" },
    ...getLevelTextLayers(getLevelText(level), textX, baseline, textSize)
  ];
};

export const getCardDeckLayout = (spec: CardDeckSpec): PictureLayout => {
  const rowBottom =
    spec.level === null ? CARD_DECK_ROW_BOTTOM.withoutLevel : CARD_DECK_ROW_BOTTOM.withLevel;
  const starName = getStarLayerName(spec.rarity, spec.trained);
  const stars = Array.from({ length: getStarCount(spec.rarity) }, (_, index) =>
    spriteLayer(
      starName,
      CARD_DECK_STAR.x + index * CARD_DECK_STAR.step,
      rowBottom - CARD_DECK_STAR.size,
      CARD_DECK_STAR.size,
      CARD_DECK_STAR.size
    )
  );
  const { size: rankSize, right: rankRight } = CARD_DECK_MASTER_RANK;
  const masterRank =
    spec.masterRank === null
      ? []
      : [
          spriteLayer(
            `master-rank/masterRank_L_${spec.masterRank}.png`,
            CARD_DECK_WIDTH - rankRight - rankSize,
            rowBottom - rankSize,
            rankSize,
            rankSize
          )
        ];
  return {
    width: CARD_DECK_WIDTH,
    height: CARD_DECK_HEIGHT,
    // The `member_cutout` art is opaque (some files carry an alpha channel that is nearly
    // opaque) and covers the canvas, and the frame's corners are opaque.
    opaque: true,
    layers: [
      artLayer(spec, CARD_DECK_WIDTH),
      // In the game the bar is under the frame.
      ...(spec.level === null ? [] : levelLayers(spec.level)),
      {
        source: { kind: "static", name: `card-frames/cardFrame_M_${spec.rarity}.png` },
        x: 0,
        y: 0,
        width: CARD_DECK_WIDTH,
        height: CARD_DECK_HEIGHT,
        // Site choice: the sprite is 312×512 and the card 310×512. `cover` keeps the sprite at
        // its size and crops one column from each side, which only shortens the top and bottom
        // bands by a pixel, so the frame's thin lines are not resampled.
        fit: "cover"
      },
      attrLayer(spec.attr),
      ...stars,
      ...masterRank
    ]
  };
};

export const getCardDeckSlimLayout = (spec: CardDeckSlimSpec): PictureLayout => ({
  width: CARD_DECK_SLIM_WIDTH,
  height: CARD_DECK_HEIGHT,
  opaque: true,
  layers: [
    artLayer(spec, CARD_DECK_SLIM_WIDTH),
    {
      source: { kind: "static", name: `card-frames/cardFrame_MSlim_${spec.rarity}.png` },
      x: 0,
      y: 0,
      width: CARD_DECK_SLIM_WIDTH,
      height: CARD_DECK_HEIGHT,
      fit: "fill"
    },
    attrLayer(spec.attr)
  ]
});
