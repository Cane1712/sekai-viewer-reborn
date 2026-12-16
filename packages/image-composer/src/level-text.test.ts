import { describe, expect, it } from "vitest";
import {
  LEVEL_GLYPH_SPRITE_SCALE,
  LEVEL_GLYPH_UNITS,
  LEVEL_GLYPHS
} from "./assets/level-glyphs/metrics";
import { getLevelTextLayers } from "./level-text";
import { STATIC_LAYER_NAMES } from "./layout";

type GlyphBox = readonly [name: string, x: number, y: number, width: number, height: number];

/** The layers are the glyph sprites at exactly these fractional boxes, stretched to fill them. */
const expectGlyphs = (
  layers: ReturnType<typeof getLevelTextLayers>,
  expected: readonly GlyphBox[]
): void => {
  expect(layers).toHaveLength(expected.length);
  layers.forEach((layer, index) => {
    const [name, x, y, width, height] = expected[index]!;
    expect(layer.source).toEqual({ kind: "static", name: `level-glyphs/glyph_${name}.png` });
    expect(layer.fit).toBe("fill");
    expect(layer.x).toBeCloseTo(x, 4);
    expect(layer.y).toBeCloseTo(y, 4);
    expect(layer.width).toBeCloseTo(width, 4);
    expect(layer.height).toBeCloseTo(height, 4);
  });
};

describe("level glyphs", () => {
  it("bundles a sprite for every glyph of a level, and a space", () => {
    expect(LEVEL_GLYPH_UNITS).toBe(35);
    expect(LEVEL_GLYPH_SPRITE_SCALE).toBe(2);
    expect(Object.keys(LEVEL_GLYPHS).sort()).toEqual(
      [" ", ".", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "L", "v"].sort()
    );
    expect(LEVEL_GLYPHS[" "]).toEqual({ advance: 12.07812 });
  });

  it("keeps the game's advances, without kerning", () => {
    expect(LEVEL_GLYPHS.L.advance).toBe(22.1875);
    expect(LEVEL_GLYPHS.v.advance).toBe(20.09375);
    // Read from the font file: the game's static atlas has no `.`.
    expect(LEVEL_GLYPHS["."].advance).toBe(12.075);
    for (const digit of "0123456789") {
      expect(LEVEL_GLYPHS[digit as "0"].advance).toBe(24.15625);
    }
  });

  it("cuts each sprite to the game's glyph box, give or take a sprite pixel", () => {
    const pixel = 1 / LEVEL_GLYPH_SPRITE_SCALE;
    for (const glyph of Object.values(LEVEL_GLYPHS)) {
      if (!("sprite" in glyph)) continue;
      const { sprite } = glyph;
      expect(STATIC_LAYER_NAMES).toContain(glyph.name);
      // The sprite holds the whole glyph box, with at most a partly covered pixel on each side.
      expect(glyph.bearingX - sprite.left).toBeGreaterThanOrEqual(0);
      expect(glyph.bearingX - sprite.left).toBeLessThanOrEqual(pixel);
      expect(sprite.top - glyph.bearingY).toBeGreaterThanOrEqual(0);
      expect(sprite.top - glyph.bearingY).toBeLessThanOrEqual(pixel);
      const rightGap = sprite.left + sprite.width - (glyph.bearingX + glyph.width);
      expect(rightGap).toBeGreaterThanOrEqual(0);
      expect(rightGap).toBeLessThanOrEqual(pixel);
      const bottomGap = glyph.bearingY - glyph.height - (sprite.top - sprite.height);
      expect(bottomGap).toBeGreaterThanOrEqual(0);
      expect(bottomGap).toBeLessThanOrEqual(pixel);
    }
  });
});

describe("getLevelTextLayers", () => {
  it("lays the thumbnail's Lv.60 out from the pen at x 9.5 on the baseline 143, 24 to the em", () => {
    expectGlyphs(getLevelTextLayers("Lv.60", 9.5, 143, 24), [
      ["L", 11.557143, 124.142857, 12.685714, 18.857143],
      ["v", 24.371429, 129.628571, 14.4, 13.371429],
      ["dot", 40.207143, 138.542857, 4.8, 4.457143],
      ["6", 47.458571, 123.457143, 15.085714, 20.228571],
      ["0", 64.022857, 123.457143, 15.085714, 20.228571]
    ]);
  });

  it("lays the thumbnail's Lv.7 out", () => {
    expectGlyphs(getLevelTextLayers("Lv.7", 9.5, 143, 24), [
      ["L", 11.557143, 124.142857, 12.685714, 18.857143],
      ["v", 24.371429, 129.628571, 14.4, 13.371429],
      ["dot", 40.207143, 138.542857, 4.8, 4.457143],
      ["7", 48.487143, 124.142857, 13.714286, 18.857143]
    ]);
  });

  it("lays the deck card's Lv.60 out from the pen at x 12.9 on the baseline 493.745, 28 to the em", () => {
    expectGlyphs(getLevelTextLayers("Lv.60", 12.9, 493.745, 28), [
      ["L", 15.3, 471.745, 14.8, 22],
      ["v", 30.25, 478.145, 16.8, 15.6],
      ["dot", 48.725, 488.545, 5.6, 5.2],
      ["6", 57.185, 470.945, 17.6, 23.6],
      ["0", 76.51, 470.945, 17.6, 23.6]
    ]);
  });

  it("moves the pen over spaces without drawing them (the deck card's Lv.  7)", () => {
    expectGlyphs(getLevelTextLayers("Lv.  7", 12.9, 493.745, 28), [
      ["L", 15.3, 471.745, 14.8, 22],
      ["v", 30.25, 478.145, 16.8, 15.6],
      ["dot", 48.725, 488.545, 5.6, 5.2],
      ["7", 77.709992, 471.745, 16, 22]
    ]);
  });

  it("puts two-digit levels straight after the dot (the deck card's Lv.10)", () => {
    expectGlyphs(getLevelTextLayers("Lv.10", 12.9, 493.745, 28), [
      ["L", 15.3, 471.745, 14.8, 22],
      ["v", 30.25, 478.145, 16.8, 15.6],
      ["dot", 48.725, 488.545, 5.6, 5.2],
      ["1", 59.185, 471.745, 10.8, 22],
      ["0", 76.51, 470.945, 17.6, 23.6]
    ]);
  });

  it("rejects a text it has no glyphs for", () => {
    expect(() => getLevelTextLayers("Lv.-1", 0, 0, 10)).toThrow("No glyphs");
  });
});
