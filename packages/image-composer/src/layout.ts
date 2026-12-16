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
  "master-rank/masterRank_S_5.png",
  "honor/frame_degree_m_1.png",
  "honor/frame_degree_m_2.png",
  "honor/frame_degree_m_3.png",
  "honor/frame_degree_m_4.png",
  "honor/frame_degree_s_1.png",
  "honor/frame_degree_s_2.png",
  "honor/frame_degree_s_3.png",
  "honor/frame_degree_s_4.png",
  "honor/icon_degreeLv.png",
  "honor/icon_degreeLv6.png",
  "honor/bonds/degree_bgBase.png",
  "honor/bonds/degree_bgColor.png",
  "honor/bonds/degree_bgTexture_main.png",
  "honor/bonds/degree_bgTexture_sub.png",
  "honor/bonds/mask_degree_main.png",
  "honor/bonds/mask_degree_sub.png",
  "honor/live-master/live_master_honor_star_1.png",
  "honor/live-master/live_master_honor_star_2.png",
  "honor/live-master/number_0.png",
  "honor/live-master/number_1.png",
  "honor/live-master/number_2.png",
  "honor/live-master/number_3.png",
  "honor/live-master/number_4.png",
  "honor/live-master/number_5.png",
  "honor/live-master/number_6.png",
  "honor/live-master/number_7.png",
  "honor/live-master/number_8.png",
  "honor/live-master/number_9.png"
] as const;
export type StaticLayerName = (typeof STATIC_LAYER_NAMES)[number];

/** A colour with its opacity from 0 (transparent) to 1 (opaque). */
export type LayerColor = Readonly<{ r: number; g: number; b: number; alpha: number }>;

export type LayerSource =
  | { kind: "static"; name: StaticLayerName }
  /**
   * A bucket-relative asset key, read from the first region in `regions` that has it. The key may
   * end in a query (such as `?v=2`), which is sent as it is. Missing from every region, the
   * picture does not exist, unless the layer is `optional`: then it is left out.
   */
  | { kind: "remote"; key: string; regions: readonly PictureRegion[]; optional?: boolean }
  /** The whole box in one colour; `fit` does not apply. */
  | { kind: "solid"; color: LayerColor };

/**
 * How a source fills its box: `cover` crops to fill it (CSS `object-fit: cover`), `fill`
 * stretches (`object-fit: fill`), `contain` fits it whole and centres it (`object-fit: contain`,
 * SVG `preserveAspectRatio="xMidYMid meet"`). `slice` stretches it as a Unity `Sliced` image
 * with the layer's `slice` borders (`getSliceColumns`). `native` draws it at its own pixel size,
 * centred on the box's centre and moved by the first of the layer's `nativeOffsets` whose width
 * is the source's (Unity `SetNativeSize` and an `anchoredPosition` chosen by sprite width); what
 * falls outside the canvas is cut off.
 */
export type LayerFit = "cover" | "fill" | "contain" | "slice" | "native";

/** Left and right border widths of a horizontally 9-sliced source, in source pixels. */
export type LayerSlice = Readonly<{ left: number; right: number }>;

/** Where a `native` layer goes for a source of one width: its centre moved by (dx, dy). */
export type NativeOffset = Readonly<{ width: number; dx: number; dy: number }>;

/**
 * An image that hides the parts of a layer where it is transparent: the layer's alpha is
 * multiplied by the mask's (SVG `mask-type="alpha"`). It is drawn like a layer, in canvas
 * pixels, and never shows itself.
 */
export type LayerMask = Readonly<{
  source: Extract<LayerSource, { kind: "static" }>;
  x: number;
  y: number;
  width: number;
  height: number;
  fit: "fill" | "slice";
  slice?: LayerSlice;
  rotate?: 180;
}>;

/**
 * One layer: a box on the canvas. Most layouts use integer pixel boxes;
 * a fractional box is drawn at its exact sub-pixel place (4× supersampled, then averaged down).
 * What falls outside the canvas is cut off.
 */
export type PictureLayer = Readonly<{
  source: LayerSource;
  x: number;
  y: number;
  width: number;
  height: number;
  fit: LayerFit;
  /** The borders of a `slice` layer. */
  slice?: LayerSlice;
  /** Where a `native` layer goes by source width; any other width stays centred. */
  nativeOffsets?: readonly NativeOffset[];
  /** Multiplies every pixel (Unity `Graphic.color`): a white sprite takes this colour. */
  tint?: LayerColor;
  /** Turns the fitted image half a turn about its box's centre. */
  rotate?: 180;
  /** Masks applied one after another. */
  masks?: readonly LayerMask[];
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

/** A bundled sprite fitted whole into its box. */
export const spriteLayer = (
  name: StaticLayerName,
  x: number,
  y: number,
  width: number,
  height: number
): PictureLayer => ({
  source: { kind: "static", name },
  ...toPixelBox(x, y, width, height),
  fit: "contain"
});

/** One destination column of a sliced image and the source column stretched into it. */
export type SliceColumn = Readonly<{
  x: number;
  width: number;
  sourceX: number;
  sourceWidth: number;
}>;

/**
 * The columns Unity draws a horizontally `Sliced` image with into a box from `x` that is `width`
 * wide: the left and right borders at their own width and the centre stretched between them.
 * When the box is narrower than both borders, the borders shrink alike. A source without a
 * centre stretches its seam: the column half a pixel either side of it.
 */
export const getSliceColumns = (
  sourceWidth: number,
  slice: LayerSlice,
  x: number,
  width: number
): SliceColumn[] => {
  const borderScale = Math.min(1, width / (slice.left + slice.right));
  const left = slice.left * borderScale;
  const right = slice.right * borderScale;
  const centre = width - left - right;
  const sourceCentre = sourceWidth - slice.left - slice.right;
  return [
    { x, width: left, sourceX: 0, sourceWidth: slice.left },
    ...(centre > 0
      ? [
          {
            x: x + left,
            width: centre,
            sourceX: sourceCentre > 0 ? slice.left : slice.left - 0.5,
            sourceWidth: sourceCentre > 0 ? sourceCentre : 1
          }
        ]
      : []),
    {
      x: x + width - right,
      width: right,
      sourceX: sourceWidth - slice.right,
      sourceWidth: slice.right
    }
  ].filter((column) => column.width > 0);
};
