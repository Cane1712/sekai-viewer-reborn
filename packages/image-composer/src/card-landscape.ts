import {
  getStarCount,
  getStarLayerName,
  type CardAttribute,
  type CardRarity
} from "./card-thumbnail";
import { spriteLayer, type PictureLayout, type PictureRegion } from "./layout";

/**
 * The landscape card in the game's own layout (`UIPartsCardSmallStill`, the 940×530 card that
 * also backs the profile leader card): the `member_small` art, the `cardFrame_L_<level>.png`
 * frame over the whole card, the 88 attribute icon at the top right, the rarity column at the
 * bottom left and, when a rank is known, the master rank diamond at the bottom right.
 *
 * Every number below is a game coordinate on the 940×530 canvas, read from the JP 7.1.1 prefab in
 * one offline analysis (workspace `docs/game-data-knowledge/assets.md`, "游戏内卡牌的呈现形式与图层")
 * and not independently re-checked. The game anchors some of them to the right or bottom edge;
 * they are given here as top-left boxes.
 */
export const CARD_LANDSCAPE_WIDTH = 940;
export const CARD_LANDSCAPE_HEIGHT = 530;

/**
 * The attribute icon `icon_attribute_<attr>_88`, drawn 88×92 with its right edge 40 from the
 * card's right edge and its top at 0.
 */
export const CARD_LANDSCAPE_ATTR_ICON = Object.freeze({
  x: CARD_LANDSCAPE_WIDTH - 40 - 88,
  y: 0,
  width: 88,
  height: 92
});

/**
 * The rarity column: 55.76² stars at x 24.2 in a container whose bottom is 17 above the card's
 * bottom edge. `offsets` are each star's bottom edge above the container's bottom, first (lowest)
 * star first; `getCardLandscapeStarY` turns them into top edges.
 */
export const CARD_LANDSCAPE_STAR = Object.freeze({
  x: 24.2,
  size: 55.76,
  columnBottom: 17,
  offsets: Object.freeze([10.76, 58.82, 106.89, 154.96])
});

/** The master rank diamond `masterRank_L_<rank>`, 104×104, 24 from the right and bottom edges. */
export const CARD_LANDSCAPE_MASTER_RANK = Object.freeze({
  x: CARD_LANDSCAPE_WIDTH - 24 - 104,
  y: CARD_LANDSCAPE_HEIGHT - 24 - 104,
  size: 104
});

/** Top edge of star `index` (0 is the lowest) on the 940×530 canvas. */
export const getCardLandscapeStarY = (index: number): number =>
  CARD_LANDSCAPE_HEIGHT -
  CARD_LANDSCAPE_STAR.columnBottom -
  (CARD_LANDSCAPE_STAR.offsets[index] ?? 0) -
  CARD_LANDSCAPE_STAR.size;

/** The master ranks the game draws a diamond for; it draws nothing for rank 0. */
export const CARD_MASTER_RANKS = [1, 2, 3, 4, 5] as const;
export type CardMasterRank = (typeof CARD_MASTER_RANKS)[number];

export const isCardMasterRank = (value: number): value is CardMasterRank =>
  (CARD_MASTER_RANKS as readonly number[]).includes(value);

export type CardLandscapeSpec = Readonly<{
  kind: "card-landscape";
  /** The page's region: the art is read from the JP bucket, then from this region's. */
  region: PictureRegion;
  assetBundleName: string;
  /** The artwork state already resolved by the caller (`resolveCardTrained`). */
  trained: boolean;
  rarity: CardRarity;
  attr: CardAttribute;
  /** The master rank diamond to draw, or null to draw none. */
  masterRank: CardMasterRank | null;
}>;

/** Bucket-relative key of a card's landscape art (content-site `getCardSmallAssetURL`). */
export const getCardLandscapeArtKey = (assetBundleName: string, trained: boolean): string =>
  `character/member_small/${assetBundleName}/card_${trained ? "after_training" : "normal"}.webp`;

/**
 * The landscape card drawn `scale` times its game size on a canvas of the scaled size rounded to
 * whole pixels: 1 for the landscape card, smaller for the pictures the game draws as a scaled
 * copy of it (the gacha result card).
 */
export const getScaledCardLandscapeLayout = (
  spec: Omit<CardLandscapeSpec, "kind">,
  scale: number
): PictureLayout => {
  const width = Math.round(CARD_LANDSCAPE_WIDTH * scale);
  const height = Math.round(CARD_LANDSCAPE_HEIGHT * scale);
  const full = { x: 0, y: 0, width, height };
  const sprite = (
    name: Parameters<typeof spriteLayer>[0],
    x: number,
    y: number,
    w: number,
    h: number
  ) => spriteLayer(name, x * scale, y * scale, w * scale, h * scale);
  const regions: readonly PictureRegion[] = spec.region === "jp" ? ["jp"] : ["jp", spec.region];
  const starName = getStarLayerName(spec.rarity, spec.trained);
  const stars = Array.from({ length: getStarCount(spec.rarity) }, (_, index) =>
    sprite(
      starName,
      CARD_LANDSCAPE_STAR.x,
      getCardLandscapeStarY(index),
      CARD_LANDSCAPE_STAR.size,
      CARD_LANDSCAPE_STAR.size
    )
  );
  const masterRank =
    spec.masterRank === null
      ? []
      : [
          sprite(
            `master-rank/masterRank_L_${spec.masterRank}.png`,
            CARD_LANDSCAPE_MASTER_RANK.x,
            CARD_LANDSCAPE_MASTER_RANK.y,
            CARD_LANDSCAPE_MASTER_RANK.size,
            CARD_LANDSCAPE_MASTER_RANK.size
          )
        ];
  return {
    width,
    height,
    // The art covers the canvas and the L frame's corners are opaque.
    opaque: true,
    layers: [
      {
        source: {
          kind: "remote",
          key: getCardLandscapeArtKey(spec.assetBundleName, spec.trained),
          regions
        },
        ...full,
        fit: "cover",
        shadows: []
      },
      {
        source: { kind: "static", name: `card-frames/cardFrame_L_${spec.rarity}.png` },
        ...full,
        fit: "fill",
        shadows: []
      },
      // The 88 sprite is drawn into the game's 88×92 box with `contain`, so a sprite of another
      // aspect ratio is centred in it instead of being distorted.
      sprite(
        `card-icons/icon_attribute_${spec.attr}_88.png`,
        CARD_LANDSCAPE_ATTR_ICON.x,
        CARD_LANDSCAPE_ATTR_ICON.y,
        CARD_LANDSCAPE_ATTR_ICON.width,
        CARD_LANDSCAPE_ATTR_ICON.height
      ),
      ...stars,
      ...masterRank
    ]
  };
};

export const getCardLandscapeLayout = (spec: CardLandscapeSpec): PictureLayout =>
  getScaledCardLandscapeLayout(spec, 1);
