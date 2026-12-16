import { describe, expect, it } from "vitest";
import { LEVEL_GLYPH_EM, LEVEL_GLYPH_HEIGHT, LEVEL_GLYPHS } from "./assets/level-glyphs/metrics";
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
  it("bundles a sprite for every glyph of a level", () => {
    expect(LEVEL_GLYPH_EM).toBe(56);
    expect(Object.keys(LEVEL_GLYPHS).sort()).toEqual(
      [".", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "L", "v"].sort()
    );
    for (const { name, inkTop, inkBottom } of Object.values(LEVEL_GLYPHS)) {
      expect(STATIC_LAYER_NAMES).toContain(name);
      expect(inkTop).toBeGreaterThanOrEqual(0);
      expect(inkBottom).toBeLessThanOrEqual(LEVEL_GLYPH_HEIGHT);
    }
  });
});

describe("getLevelTextLayers", () => {
  it("lays the deck card's Lv.60 out from x 16, its L centred on the box", () => {
    // Half the sprites' 56-pixel em: each box is the sprite's size times 0.5, unrounded.
    expectGlyphs(getLevelTextLayers(60, 16, 456, 48, 28), [
      ["L", 16, 469.75, 14.5, 26],
      ["v", 31.1, 469.75, 15.5, 26],
      ["dot", 46.1, 469.75, 4.5, 26],
      ["6", 52.9, 469.75, 14.5, 26],
      ["0", 68.45, 469.75, 14.5, 26]
    ]);
  });

  it("keeps every level on one baseline", () => {
    expect(getLevelTextLayers(1, 16, 456, 48, 28).map((layer) => layer.y)).toEqual(
      Array(4).fill(469.75)
    );
  });

  it("scales the glyphs to the thumbnail's 16 pixels and kerns 11, keeping their shape", () => {
    const scale = 16 / 56;
    expectGlyphs(getLevelTextLayers(37, 6, 120, 26, 16), [
      ["L", 6, 127.142857, 29 * scale, 52 * scale],
      ["v", 14.628571, 127.142857, 31 * scale, 52 * scale],
      ["dot", 23.2, 127.142857, 9 * scale, 52 * scale],
      ["3", 27.085714, 127.142857, 28 * scale, 52 * scale],
      ["7", 35.971429, 127.142857, 29 * scale, 52 * scale]
    ]);
    expectGlyphs(getLevelTextLayers(11, 6, 120, 26, 16).slice(3), [
      ["1", 27.657143, 127.142857, 19 * scale, 52 * scale],
      ["1", 35.685714, 127.142857, 19 * scale, 52 * scale]
    ]);
  });

  it("rejects a level it has no glyphs for", () => {
    expect(() => getLevelTextLayers(-1, 0, 0, 10, 10)).toThrow("No glyphs");
  });
});
