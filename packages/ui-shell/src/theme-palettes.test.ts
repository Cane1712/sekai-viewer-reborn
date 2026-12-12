import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getThemeColor, themeNames } from "./theme-controls.types";
import {
  contrastRatio,
  primaryTint,
  renderPalettesCss,
  themePalettes,
  toHex
} from "./theme-palettes";

const palettesCss = readFileSync(resolve(process.cwd(), "../ui-tokens/src/palettes.css"), "utf8");

const schemes = themeNames.flatMap((name) =>
  (["light", "dark"] as const).map((mode) => ({ name, mode, scheme: themePalettes[name][mode] }))
);

describe("theme palettes", () => {
  it("matches the generated palettes.css (run `pnpm palettes:generate` after a change)", () => {
    expect(palettesCss).toBe(renderPalettesCss());
  });

  it("makes Miku the palette of a page without a known data-theme, light or dark", () => {
    expect(palettesCss).toMatch(
      /^:root,\n:root\[data-theme="miku"\] \{\n {2}--color-primary: #33ccbb;/m
    );
    expect(palettesCss).toMatch(/^:root\.dark,\n:root\.dark\[data-theme="miku"\] \{/m);
    for (const name of themeNames) {
      expect(palettesCss).toContain(`:root[data-theme="${name}"] {`);
      expect(palettesCss).toContain(`:root.dark[data-theme="${name}"] {`);
    }
  });

  it.each(schemes)("uses the exact game colour as the $name $mode primary", ({ name, scheme }) => {
    expect(scheme.primary).toBe(getThemeColor(name));
  });

  it.each(schemes)("keeps 4.5:1 for primary-content on the $name $mode primary", ({ scheme }) => {
    expect(contrastRatio(scheme.primaryContent, scheme.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(schemes)(
    "keeps 4.5:1 for the $name $mode accent on every archive surface and the primary tint",
    ({ scheme }) => {
      expect(
        contrastRatio(scheme.accentOnSurface, scheme.surfaces.base100!)
      ).toBeGreaterThanOrEqual(4.5);
      for (const surface of Object.values(scheme.surfaces)) {
        expect(contrastRatio(scheme.accentOnSurface, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  );

  it("composites the primary tint over a surface in sRGB", () => {
    expect(primaryTint("#ffffff", "#000000", 0.4)).toBe("#666666");
    expect(primaryTint("#33ccbb", "oklch(100% 0 0)")).toBe("#ebfaf8");
    expect(themePalettes.kaito.light.surfaces.primaryTint).toBe(primaryTint("#3366cc", "#ffffff"));
  });

  it("records the default (Miku light) accent in design-tokens.json", () => {
    const tokens = JSON.parse(
      readFileSync(resolve(process.cwd(), "../ui-tokens/src/design-tokens.json"), "utf8")
    ) as {
      color: {
        accent: Record<string, string>;
        text: Record<string, string>;
        focus: Record<string, string>;
      };
    };
    const miku = themePalettes.miku.light;
    expect(tokens.color.accent).toMatchObject({
      primary: toHex(miku.primary),
      primarySoft: miku.surfaces.primaryTint,
      primaryContent: toHex(miku.primaryContent),
      onSurface: toHex(miku.accentOnSurface)
    });
    expect(tokens.color.text.link).toBe(toHex(miku.accentOnSurface));
    expect(tokens.color.focus.ring).toBe(toHex(miku.accentOnSurface));
    expect(tokens.color.focus.offset).toBe(toHex(miku.surfaces.base100!));
  });

  it("computes WCAG contrast ratios for hex and oklch colours", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("oklch(100% 0 0)", "#ffffff")).toBeCloseTo(1, 3);
    expect(contrastRatio("#3366cc", "#ffffff")).toBeCloseTo(5.37, 2);
    // White on MEIKO's #dd4444 is short of 4.5:1, which is why it takes a dark ink.
    expect(contrastRatio("#dd4444", "#ffffff")).toBeLessThan(4.5);
    expect(() => contrastRatio("red", "#ffffff")).toThrow("Unsupported colour: red");
  });
});
