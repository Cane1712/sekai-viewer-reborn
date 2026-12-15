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
  "card-frames/cardFrame_S_1.png",
  "card-frames/cardFrame_S_2.png",
  "card-frames/cardFrame_S_3.png",
  "card-frames/cardFrame_S_4.png",
  "card-frames/cardFrame_S_bd.png",
  "card-icons/icon_attribute_cool_64.png",
  "card-icons/icon_attribute_cute_64.png",
  "card-icons/icon_attribute_happy_64.png",
  "card-icons/icon_attribute_mysterious_64.png",
  "card-icons/icon_attribute_pure_64.png",
  "card-icons/rarity_birthday.png",
  "card-icons/rarity_star_afterTraining.png",
  "card-icons/rarity_star_normal.png"
] as const;
export type StaticLayerName = (typeof STATIC_LAYER_NAMES)[number];

export type LayerSource =
  | { kind: "static"; name: StaticLayerName }
  /** A bucket-relative asset key, read from the first region in `regions` that has it. */
  | { kind: "remote"; key: string; regions: readonly PictureRegion[] };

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
}>;
