import {
  CARD_LANDSCAPE_HEIGHT,
  CARD_LANDSCAPE_WIDTH,
  getScaledCardLandscapeLayout,
  type CardLandscapeSpec
} from "./card-landscape";
import type { PictureLayout } from "./layout";

/**
 * The gacha result card (`UIPartsCardThumbnailXL`, 320×180): the game draws the 940×530 landscape
 * card's layout uniformly scaled by 0.34, so this layout is that one at this scale and has no
 * numbers of its own. Read from the JP 7.1.1 prefab in one offline analysis (workspace
 * `docs/game-data-knowledge/assets.md`, "游戏内卡牌的呈现形式与图层"), not independently
 * re-checked. The game also draws a reward ribbon and a NEW mark on it; this picture leaves both
 * out.
 */
export const CARD_GACHA_RESULT_SCALE = 0.34;
/** 940 × 0.34 = 319.6 and 530 × 0.34 = 180.2, rounded to whole pixels: the game's 320×180. */
export const CARD_GACHA_RESULT_WIDTH = Math.round(CARD_LANDSCAPE_WIDTH * CARD_GACHA_RESULT_SCALE);
export const CARD_GACHA_RESULT_HEIGHT = Math.round(CARD_LANDSCAPE_HEIGHT * CARD_GACHA_RESULT_SCALE);

export type CardGachaResultSpec = Omit<CardLandscapeSpec, "kind"> & {
  readonly kind: "card-gacha-result";
};

export const getCardGachaResultLayout = (spec: CardGachaResultSpec): PictureLayout =>
  getScaledCardLandscapeLayout(spec, CARD_GACHA_RESULT_SCALE);
