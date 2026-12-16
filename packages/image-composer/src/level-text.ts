import {
  LEVEL_GLYPH_EM,
  LEVEL_GLYPH_HEIGHT,
  LEVEL_GLYPH_KERNING,
  LEVEL_GLYPHS
} from "./assets/level-glyphs/metrics";
import type { PictureLayer } from "./layout";

type LevelGlyph = keyof typeof LEVEL_GLYPHS;

const isLevelGlyph = (char: string): char is LevelGlyph => Object.hasOwn(LEVEL_GLYPHS, char);

/**
 * `Lv.{level}` in white Roboto Bold, `size` pixels to the em, as one sprite layer per glyph (the
 * glyphs are pre-drawn, so no host needs a font): its ink starts at `x`, and the `L` (cap height
 * on the baseline, so every level sits on the same baseline) is centred on the height of the box
 * from `top` that is `height` tall.
 */
export const getLevelTextLayers = (
  level: number,
  x: number,
  top: number,
  height: number,
  size: number
): PictureLayer[] => {
  const chars = [...`Lv.${level}`];
  if (!chars.every(isLevelGlyph)) throw new Error(`No glyphs for the level ${level}.`);
  const glyphs = chars.map((char) => LEVEL_GLYPHS[char]);
  let pen = 0;
  const lefts = chars.map((char, index) => {
    const left = pen + LEVEL_GLYPHS[char].left;
    pen += LEVEL_GLYPHS[char].advance + (LEVEL_GLYPH_KERNING[char + (chars[index + 1] ?? "")] ?? 0);
    return left;
  });
  const inkLeft = Math.min(...lefts);
  const { inkTop, inkBottom } = LEVEL_GLYPHS.L;
  const scale = size / LEVEL_GLYPH_EM;
  const glyphTop = top + (height - (inkBottom - inkTop) * scale) / 2 - inkTop * scale;
  return glyphs.map((glyph, index) => ({
    source: { kind: "static", name: glyph.name },
    // The exact fractional box: the sprite keeps its shape and the text its spacing, drawn at
    // its sub-pixel place (rounding each box to whole pixels distorted 8-pixel glyphs by 1).
    x: x + (lefts[index]! - inkLeft) * scale,
    y: glyphTop,
    width: glyph.width * scale,
    height: LEVEL_GLYPH_HEIGHT * scale,
    fit: "fill"
  }));
};
