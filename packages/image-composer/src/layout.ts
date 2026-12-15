/**
 * The environment-free description of a composed picture: a canvas size and the layers drawn on
 * it, bottom first. The server entry (`@platform/image-composer/server`) turns a layout into
 * bytes; this module never touches files, the network, or Node APIs, so the browser bundle can
 * import it.
 */

/** Asset regions a remote layer may be read from, in the asset host's bucket naming. */
export const PICTURE_REGIONS = ["jp", "en", "tw", "kr", "cn"] as const;
export type PictureRegion = (typeof PICTURE_REGIONS)[number];

export const isPictureRegion = (value: string): value is PictureRegion =>
  (PICTURE_REGIONS as readonly string[]).includes(value);

/** Files shipped with this package under `src/assets` that a layout may draw. */
export const STATIC_LAYER_NAMES = [
  "card-frames/cardFrame_L_1.png",
  "card-frames/cardFrame_L_2.png",
  "card-frames/cardFrame_L_3.png",
  "card-frames/cardFrame_L_4.png",
  "card-frames/cardFrame_L_bd.png",
  "card-frames/cardFrame_M_1.png",
  "card-frames/cardFrame_M_2.png",
  "card-frames/cardFrame_M_3.png",
  "card-frames/cardFrame_M_4.png",
  "card-frames/cardFrame_M_bd.png",
  "card-frames/cardFrame_MSlim_1.png",
  "card-frames/cardFrame_MSlim_2.png",
  "card-frames/cardFrame_MSlim_3.png",
  "card-frames/cardFrame_MSlim_4.png",
  "card-frames/cardFrame_MSlim_bd.png",
  "card-frames/cardFrame_S_1.png",
  "card-frames/cardFrame_S_2.png",
  "card-frames/cardFrame_S_3.png",
  "card-frames/cardFrame_S_4.png",
  "card-frames/cardFrame_S_bd.png",
  "card-icons/icon_attribute_cool_64.png",
  "card-icons/icon_attribute_cool_88.png",
  "card-icons/icon_attribute_cute_64.png",
  "card-icons/icon_attribute_cute_88.png",
  "card-icons/icon_attribute_happy_64.png",
  "card-icons/icon_attribute_happy_88.png",
  "card-icons/icon_attribute_mysterious_64.png",
  "card-icons/icon_attribute_mysterious_88.png",
  "card-icons/icon_attribute_pure_64.png",
  "card-icons/icon_attribute_pure_88.png",
  "card-icons/rarity_birthday.png",
  "card-icons/rarity_star_afterTraining.png",
  "card-icons/rarity_star_normal.png",
  "level-glyphs/glyph_0.png",
  "level-glyphs/glyph_1.png",
  "level-glyphs/glyph_2.png",
  "level-glyphs/glyph_3.png",
  "level-glyphs/glyph_4.png",
  "level-glyphs/glyph_5.png",
  "level-glyphs/glyph_6.png",
  "level-glyphs/glyph_7.png",
  "level-glyphs/glyph_8.png",
  "level-glyphs/glyph_9.png",
  "level-glyphs/glyph_L.png",
  "level-glyphs/glyph_dot.png",
  "level-glyphs/glyph_v.png",
  "master-rank/masterRank_L_1.png",
  "master-rank/masterRank_L_2.png",
  "master-rank/masterRank_L_3.png",
  "master-rank/masterRank_L_4.png",
  "master-rank/masterRank_L_5.png",
  "master-rank/masterRank_S_1.png",
  "master-rank/masterRank_S_2.png",
  "master-rank/masterRank_S_3.png",
  "master-rank/masterRank_S_4.png",
  "master-rank/masterRank_S_5.png"
] as const;
export type StaticLayerName = (typeof STATIC_LAYER_NAMES)[number];

/** A colour with its opacity from 0 (transparent) to 1 (opaque). */
export type LayerColor = Readonly<{ r: number; g: number; b: number; alpha: number }>;

export type LayerSource =
  | { kind: "static"; name: StaticLayerName }
  /** A bucket-relative asset key, read from the first region in `regions` that has it. */
  | { kind: "remote"; key: string; regions: readonly PictureRegion[] }
  /** The whole box in one colour; `fit` does not apply. */
  | { kind: "solid"; color: LayerColor };

/**
 * How a source fills its box: `cover` crops to fill it (CSS `object-fit: cover`), `fill`
 * stretches (`object-fit: fill`), `contain` fits it whole and centres it (`object-fit: contain`,
 * SVG `preserveAspectRatio="xMidYMid meet"`).
 */
export type LayerFit = "cover" | "fill" | "contain";

/** A CSS `drop-shadow()` in canvas pixels: offset, Gaussian standard deviation, black opacity. */
export type DropShadow = Readonly<{ dx: number; dy: number; sigma: number; opacity: number }>;

/** One layer: integer pixel box on the canvas, drawn after its shadows. */
export type PictureLayer = Readonly<{
  source: LayerSource;
  x: number;
  y: number;
  width: number;
  height: number;
  fit: LayerFit;
  shadows: readonly DropShadow[];
}>;

export type PictureLayout = Readonly<{
  width: number;
  height: number;
  layers: readonly PictureLayer[];
  /**
   * True when opaque layers cover the whole canvas, so the picture is encoded without an alpha
   * channel. Left out, the picture keeps its alpha.
   */
  opaque?: boolean;
}>;

/** A box in fractional canvas units as an integer pixel box: each edge rounded on its own. */
export const toPixelBox = (
  x: number,
  y: number,
  width: number,
  height: number
): Pick<PictureLayer, "x" | "y" | "width" | "height"> => {
  const left = Math.round(x);
  const top = Math.round(y);
  return {
    x: left,
    y: top,
    width: Math.round(x + width) - left,
    height: Math.round(y + height) - top
  };
};

/** A bundled sprite fitted whole into its box, without a shadow (the game draws none). */
export const spriteLayer = (
  name: StaticLayerName,
  x: number,
  y: number,
  width: number,
  height: number
): PictureLayer => ({
  source: { kind: "static", name },
  ...toPixelBox(x, y, width, height),
  fit: "contain",
  shadows: []
});
