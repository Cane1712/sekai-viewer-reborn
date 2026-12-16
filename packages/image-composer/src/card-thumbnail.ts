import type { CardMasterRank } from "./card-landscape";
import {
  isPictureRegion,
  spriteLayer,
  type LayerColor,
  type PictureLayer,
  type PictureLayout,
  type PictureRegion,
  type StaticLayerName
} from "./layout";
import { getLevelTextLayers } from "./level-text";

/**
 * The square card thumbnail in the game's own layout (`UIPartsCardThumbnail`, `cardFrame_S_*`)
 * over the `thumbnail/chara` art. `packages/ui-shell/src/card-thumbnail.svelte` draws the same
 * geometry in layers, in canvas pixels.
 *
 * Numbers marked "game" were read from the JP 7.1.1 prefabs in one offline analysis (workspace
 * `docs/game-data-knowledge/assets.md`, "游戏内卡牌的呈现形式与图层") and not independently
 * re-checked. Numbers marked "site choice" are not known from the game and were chosen for these
 * pictures; change them freely, raising the kind's composition version.
 */

/** Game: the thumbnail is 152×152, the size of the `cardFrame_S_*` sprites. */
export const CARD_THUMBNAIL_SIZE = 152;

/** Game: the `_64` attribute icon, drawn 34.23×36.36 at (2, 0). */
export const CARD_THUMBNAIL_ATTR_ICON = Object.freeze({ x: 2, y: 0, width: 34.23, height: 36.36 });

/**
 * Measured on the bundled `cardFrame_S_*` sprites: their opaque bottom band is the last 6 rows.
 * The star row keeps clear of it when there is no bar.
 */
export const CARD_THUMBNAIL_FRAME_BOTTOM_BAND = 6;

/**
 * The parameter bar. Game: 152×32 along the thumbnail's bottom edge, under the frame, an opaque
 * `#444466` rectangle. Its text, `Lv.{level}` in white FOT-RodinNTLG Pro EB 24 (pre-drawn glyphs,
 * `src/level-text.ts`), fills a box from x 9.5 to 111.5, 6.12 to 33.12 above the bottom edge,
 * left- and bottom-aligned. The pen starts at the box's left edge, and the baseline, 9 above the
 * bottom edge, is computed from TextMeshPro's alignment rules (the box's bottom plus the font's
 * 4.2 descent at 35 points, scaled to 24), not measured from a screenshot.
 */
export const CARD_THUMBNAIL_LEVEL_BAR = Object.freeze({
  y: CARD_THUMBNAIL_SIZE - 32,
  height: 32,
  color: Object.freeze({ r: 0x44, g: 0x44, b: 0x66, alpha: 1 }) satisfies LayerColor,
  textX: 9.5,
  baseline: CARD_THUMBNAIL_SIZE - 9,
  textSize: 24
});

/**
 * Game: the rarity stars, 22×22 in one row at x 0, 22, 44 and 66 of a container placed at
 * (4.34, 33.73) from the bottom left corner.
 */
export const CARD_THUMBNAIL_STAR = Object.freeze({ x: 4.34, size: 22, step: 22 });

/**
 * The bottom edge of the row of stars. Game: 33.73 above the thumbnail's bottom edge, reading the
 * container's offset as the position of its bottom left corner (so the row ends 1.73 above the
 * 32-pixel bar, as the deck card's row sits above its bar). Site choice: without the bar the row
 * moves down to 4 above the frame's bottom band.
 */
export const CARD_THUMBNAIL_ROW_BOTTOM = Object.freeze({
  withLevel: CARD_THUMBNAIL_SIZE - 33.73,
  withoutLevel: CARD_THUMBNAIL_SIZE - CARD_THUMBNAIL_FRAME_BOTTOM_BAND - 4
});

/**
 * Game: the master rank diamond, the 56×56 `masterRank_S` sprite drawn 54×54 in the bottom right
 * corner, over the bar when there is one. It stays there without the bar.
 */
export const CARD_THUMBNAIL_MASTER_RANK = Object.freeze({ size: 54 });

export const CARD_ATTRIBUTES = ["cool", "cute", "happy", "mysterious", "pure"] as const;
export type CardAttribute = (typeof CARD_ATTRIBUTES)[number];

/** Frame level and star kind of a rarity: `1`–`4` stars, or the birthday frame and icon. */
export const CARD_RARITIES = ["1", "2", "3", "4", "bd"] as const;
export type CardRarity = (typeof CARD_RARITIES)[number];

/** The characters real card asset bundle names use, such as `res001_no001`. */
const ASSET_BUNDLE_NAME_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const ASSET_BUNDLE_NAME_MAX_LENGTH = 64;

export const isCardAssetBundleName = (value: string): boolean =>
  value.length <= ASSET_BUNDLE_NAME_MAX_LENGTH && ASSET_BUNDLE_NAME_PATTERN.test(value);

export const isCardAttribute = (value: string): value is CardAttribute =>
  (CARD_ATTRIBUTES as readonly string[]).includes(value);

export const isCardRarity = (value: string): value is CardRarity =>
  (CARD_RARITIES as readonly string[]).includes(value);

/** `rarity_1`…`rarity_4` and `rarity_birthday` as a `CardRarity`; null for anything else. */
export const toCardRarity = (rarityType: string | null | undefined): CardRarity | null => {
  if (rarityType === "rarity_birthday") return "bd";
  const level = /^rarity_([1-4])$/.exec(rarityType ?? "")?.[1];
  return level !== undefined && isCardRarity(level) ? level : null;
};

export type CardThumbnailSpec = Readonly<{
  kind: "card-thumbnail";
  /** The page's region: the art is read from the JP bucket, then from this region's. */
  region: PictureRegion;
  assetBundleName: string;
  /** The artwork state already resolved by the caller (`resolveCardTrained`). */
  trained: boolean;
  rarity: CardRarity;
  attr: CardAttribute;
  /** The master rank diamond to draw, or null to draw none. */
  masterRank: CardMasterRank | null;
  /** The level the parameter bar shows (1–60), or null to draw no bar. */
  level: number | null;
}>;

/**
 * The spec of a card's thumbnail without a master rank or a level, or null when a value cannot be named in its URL (an unknown
 * region, rarity or attribute, or an asset bundle name with other characters); callers then keep
 * the layered rendering.
 */
export const toCardThumbnailSpec = (card: {
  region: string;
  assetBundleName: string | null | undefined;
  trained: boolean;
  rarityType: string | null | undefined;
  attr: string | null | undefined;
}): CardThumbnailSpec | null => {
  const rarity = toCardRarity(card.rarityType);
  const { assetBundleName, attr, region } = card;
  if (
    rarity === null ||
    !assetBundleName ||
    !isCardAssetBundleName(assetBundleName) ||
    !attr ||
    !isCardAttribute(attr) ||
    !isPictureRegion(region)
  ) {
    return null;
  }
  return {
    kind: "card-thumbnail",
    region,
    assetBundleName,
    trained: card.trained,
    rarity,
    attr,
    masterRank: null,
    level: null
  };
};

/** Bucket-relative key of a card's square thumbnail art (`getCardThumbnailAssetURL`). */
export const getCardThumbnailArtKey = (assetBundleName: string, trained: boolean): string =>
  `thumbnail/chara/${assetBundleName}_${trained ? "after_training" : "normal"}.webp`;

/** The star of a rarity: the birthday icon, else the trained or normal star. */
export const getStarLayerName = (rarity: CardRarity, trained: boolean): StaticLayerName => {
  if (rarity === "bd") return "card-icons/rarity_birthday.png";
  return trained ? "card-icons/rarity_star_afterTraining.png" : "card-icons/rarity_star_normal.png";
};

/** Birthday cards show one birthday icon; the others one star per level. */
export const getStarCount = (rarity: CardRarity): number => (rarity === "bd" ? 1 : Number(rarity));

const levelLayers = (level: number): PictureLayer[] => {
  const { y, height, color, textX, baseline, textSize } = CARD_THUMBNAIL_LEVEL_BAR;
  return [
    { source: { kind: "solid", color }, x: 0, y, width: CARD_THUMBNAIL_SIZE, height, fit: "fill" },
    ...getLevelTextLayers(`Lv.${level}`, textX, baseline, textSize)
  ];
};

export const getCardThumbnailLayout = (spec: CardThumbnailSpec): PictureLayout => {
  const full = { x: 0, y: 0, width: CARD_THUMBNAIL_SIZE, height: CARD_THUMBNAIL_SIZE };
  const regions: readonly PictureRegion[] = spec.region === "jp" ? ["jp"] : ["jp", spec.region];
  const rowBottom =
    spec.level === null
      ? CARD_THUMBNAIL_ROW_BOTTOM.withoutLevel
      : CARD_THUMBNAIL_ROW_BOTTOM.withLevel;
  const starName = getStarLayerName(spec.rarity, spec.trained);
  const stars = Array.from({ length: getStarCount(spec.rarity) }, (_, index) =>
    spriteLayer(
      starName,
      CARD_THUMBNAIL_STAR.x + index * CARD_THUMBNAIL_STAR.step,
      rowBottom - CARD_THUMBNAIL_STAR.size,
      CARD_THUMBNAIL_STAR.size,
      CARD_THUMBNAIL_STAR.size
    )
  );
  const rankSize = CARD_THUMBNAIL_MASTER_RANK.size;
  const rankOrigin = CARD_THUMBNAIL_SIZE - rankSize;
  const masterRank =
    spec.masterRank === null
      ? []
      : [
          spriteLayer(
            `master-rank/masterRank_S_${spec.masterRank}.png`,
            rankOrigin,
            rankOrigin,
            rankSize,
            rankSize
          )
        ];
  const { x, y, width, height } = CARD_THUMBNAIL_ATTR_ICON;
  return {
    width: CARD_THUMBNAIL_SIZE,
    height: CARD_THUMBNAIL_SIZE,
    layers: [
      {
        source: {
          kind: "remote",
          key: getCardThumbnailArtKey(spec.assetBundleName, spec.trained),
          regions
        },
        ...full,
        fit: "cover"
      },
      // In the game the bar is under the frame.
      ...(spec.level === null ? [] : levelLayers(spec.level)),
      {
        source: { kind: "static", name: `card-frames/cardFrame_S_${spec.rarity}.png` },
        ...full,
        fit: "fill"
      },
      spriteLayer(`card-icons/icon_attribute_${spec.attr}_64.png`, x, y, width, height),
      ...stars,
      ...masterRank
    ]
  };
};
