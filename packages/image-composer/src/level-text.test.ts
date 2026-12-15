import { describe, expect, it } from "vitest";
import { LEVEL_GLYPH_EM, LEVEL_GLYPH_HEIGHT, LEVEL_GLYPHS } from "./assets/level-glyphs/metrics";
import { getLevelTextLayers } from "./level-text";
import { STATIC_LAYER_NAMES } from "./layout";

const glyph = (name: string, x: number, y: number, width: number, height: number) => ({
  source: { kind: "static", name: `level-glyphs/glyph_${name}.png` },
  x,
  y,
  width,
  height,
  fit: "fill",
  shadows: []
});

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
    expect(getLevelTextLayers(60, 16, 456, 48, 28)).toEqual([
      glyph("L", 16, 470, 15, 26),
      glyph("v", 31, 470, 16, 26),
      glyph("dot", 46, 470, 5, 26),
      glyph("6", 53, 470, 14, 26),
      glyph("0", 68, 470, 15, 26)
    ]);
  });

  it("keeps every level on one baseline", () => {
    expect(getLevelTextLayers(1, 16, 456, 48, 28).map((layer) => layer.y)).toEqual(
      Array(4).fill(470)
    );
  });

  it("scales the glyphs to the thumbnail's 16 pixels and kerns 11", () => {
    expect(getLevelTextLayers(37, 6, 120, 26, 16)).toEqual([
      glyph("L", 6, 127, 8, 15),
      glyph("v", 15, 127, 8, 15),
      glyph("dot", 23, 127, 3, 15),
      glyph("3", 27, 127, 8, 15),
      glyph("7", 36, 127, 8, 15)
    ]);
    expect(getLevelTextLayers(11, 6, 120, 26, 16).slice(3)).toEqual([
      glyph("1", 28, 127, 5, 15),
      glyph("1", 36, 127, 5, 15)
    ]);
  });

  it("rejects a level it has no glyphs for", () => {
    expect(() => getLevelTextLayers(-1, 0, 0, 10, 10)).toThrow("No glyphs");
  });
});
