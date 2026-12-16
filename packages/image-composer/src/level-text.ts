import { LEVEL_GLYPH_UNITS, LEVEL_GLYPHS } from "./assets/level-glyphs/metrics";
import type { PictureLayer } from "./layout";

type LevelGlyph = keyof typeof LEVEL_GLYPHS;

const isLevelGlyph = (char: string): char is LevelGlyph => Object.hasOwn(LEVEL_GLYPHS, char);

/**
 * `text` (such as `Lv.60`) in white FOT-RodinNTLG Pro EB, the game's level font, `size` pixels
 * to the em, as one sprite layer per glyph (the glyphs are pre-drawn, so no host needs a font).
 * The pen starts at `x` on the baseline `baseline` and moves by each glyph's advance, without
 * kerning, as the game lays the level out; a space only moves the pen.
 */
export const getLevelTextLayers = (
  text: string,
  x: number,
  baseline: number,
  size: number
): PictureLayer[] => {
  const chars = [...text];
  if (!chars.every(isLevelGlyph)) throw new Error(`No glyphs for the text ${text}.`);
  const scale = size / LEVEL_GLYPH_UNITS;
  const layers: PictureLayer[] = [];
  let pen = x;
  for (const char of chars) {
    const glyph = LEVEL_GLYPHS[char];
    if ("sprite" in glyph) {
      const { sprite } = glyph;
      layers.push({
        source: { kind: "static", name: glyph.name },
        // The exact fractional box: the sprite keeps its shape and the text its spacing, drawn
        // at its sub-pixel place.
        x: pen + sprite.left * scale,
        y: baseline - sprite.top * scale,
        width: sprite.width * scale,
        height: sprite.height * scale,
        fit: "fill"
      });
    }
    pen += glyph.advance * scale;
  }
  return layers;
};
