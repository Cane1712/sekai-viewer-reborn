import { getThemeColor, themeNames, type ThemeName } from "./theme-controls.types";

/**
 * Source of truth for the Virtual Singer palettes. `packages/ui-tokens/src/palettes.css` is
 * generated from `renderPalettesCss()` by `pnpm palettes:generate`, and a test fails when the
 * file and this module disagree, so edit the values here and regenerate.
 *
 * Every palette takes its primary colour, in light and dark mode, from the game's colour code
 * for its character (`character-colors.ts`). Surfaces stay neutral in every palette, so only the
 * accent changes with the theme and the page never takes on the character's hue.
 * Because four of the six colours are too light to read on a light surface, each palette also
 * has an accent-on-surface colour: the same hue at a lightness that keeps 4.5:1 on every
 * archive surface and on the `bg-primary/10` tint over base-100 (`primaryTint`). Text, icons, borders, rings, and focus outlines drawn in the primary colour use it.
 */

/** One colour scheme of a palette, as concrete CSS colours for contrast checks. */
export type PaletteScheme = {
  readonly primary: string;
  readonly primaryContent: string;
  readonly accentOnSurface: string;
  /** Every surface text or an accent can sit on, by role name, including the primary tint. */
  readonly surfaces: Readonly<Record<string, string>>;
};

export type ThemePalette = {
  readonly light: PaletteScheme;
  readonly dark: PaletteScheme;
};

type PaletteSource = {
  /** Ink on the primary colour; at least 4.5:1 in both modes. */
  readonly primaryContent: string;
  /** The accent-on-surface colour per mode; `null` when the primary colour already passes. */
  readonly accentOnSurface: { readonly light: string | null; readonly dark: string | null };
};

const oklch = (lightness: number, chroma: number, hue: number): string =>
  `oklch(${lightness}% ${chroma} ${hue})`;

const paletteSources: Readonly<Record<ThemeName, PaletteSource>> = {
  miku: {
    primaryContent: oklch(18, 0.03, 183.7),
    accentOnSurface: { light: oklch(51.5, 0.091, 183.7), dark: null }
  },
  rin: {
    primaryContent: oklch(18, 0.03, 90.1),
    accentOnSurface: { light: oklch(52.5, 0.107, 90.1), dark: null }
  },
  len: {
    primaryContent: oklch(18, 0.03, 104.2),
    accentOnSurface: { light: oklch(52.3, 0.11, 104.2), dark: null }
  },
  luka: {
    primaryContent: oklch(18, 0.03, 2.4),
    accentOnSurface: { light: oklch(53.4, 0.081, 2.4), dark: null }
  },
  meiko: {
    // White reaches only 4.2:1 on #dd4444, so MEIKO takes a near-black ink.
    primaryContent: oklch(15, 0.02, 24.8),
    accentOnSurface: { light: oklch(54.7, 0.19, 24.8), dark: oklch(77.2, 0.134, 24.8) }
  },
  kaito: {
    primaryContent: oklch(98, 0.01, 262.3),
    accentOnSurface: { light: null, dark: oklch(76.2, 0.121, 262.3) }
  }
};

type Declaration = readonly [property: string, value: string];

/** daisyUI corner radii, the same in every palette: 4px for controls and badges, 8px for boxes. */
const radiusDeclarations: Declaration[] = [
  ["--radius-selector", "0.25rem"],
  ["--radius-field", "0.25rem"],
  ["--radius-box", "0.5rem"]
];

/** Surfaces are a neutral grey with a barely visible cool cast, the same in every palette. */
const SURFACE_HUE = 260;
const SURFACE_CHROMA = 0.003;

const lightSurfaces = () => ({
  base100: oklch(100, 0, 0),
  base200: oklch(98, SURFACE_CHROMA, SURFACE_HUE),
  base300: oklch(95, SURFACE_CHROMA, SURFACE_HUE),
  baseContent: oklch(22, SURFACE_CHROMA, SURFACE_HUE),
  canvas: oklch(97.5, SURFACE_CHROMA, SURFACE_HUE),
  sunken: oklch(95.7, SURFACE_CHROMA, SURFACE_HUE)
});

const darkSurfaces = () => ({
  base100: oklch(25, SURFACE_CHROMA, SURFACE_HUE),
  base200: oklch(20.5, SURFACE_CHROMA, SURFACE_HUE),
  base300: oklch(17.5, SURFACE_CHROMA, SURFACE_HUE),
  baseContent: oklch(96.5, SURFACE_CHROMA, SURFACE_HUE),
  canvas: oklch(16, SURFACE_CHROMA, SURFACE_HUE),
  default: oklch(26, SURFACE_CHROMA, SURFACE_HUE),
  raised: oklch(32, SURFACE_CHROMA, SURFACE_HUE),
  overlay: oklch(38, SURFACE_CHROMA, SURFACE_HUE)
});

const lightDeclarations = (name: ThemeName, source: PaletteSource): Declaration[] => {
  const surface = lightSurfaces();
  return [
    ["--color-primary", getThemeColor(name)],
    ["--color-primary-content", source.primaryContent],
    ["--color-base-100", surface.base100],
    ["--color-base-200", surface.base200],
    ["--color-base-300", surface.base300],
    ["--color-base-content", surface.baseContent],
    ["--archive-surface-canvas", surface.canvas],
    ["--archive-surface-sunken", surface.sunken],
    ["--archive-surface-default", "var(--color-base-100)"],
    ["--archive-surface-raised", "color-mix(in oklab, var(--color-base-100) 94%, white 6%)"],
    ["--archive-surface-overlay", "var(--color-base-100)"],
    ["--archive-text-strong", "var(--color-base-content)"],
    ["--archive-text-default", "color-mix(in oklab, var(--color-base-content) 88%, transparent)"],
    ["--archive-text-muted", "color-mix(in oklab, var(--color-base-content) 58%, transparent)"],
    ["--archive-border-subtle", "color-mix(in oklab, var(--color-base-content) 8%, transparent)"],
    ["--archive-border-default", "color-mix(in oklab, var(--color-base-content) 15%, transparent)"],
    ["--archive-accent-on-surface", source.accentOnSurface.light ?? "var(--color-primary)"],
    ["--archive-focus-ring", "var(--archive-accent-on-surface)"],
    ["--archive-focus-offset", "var(--color-base-100)"],
    ...radiusDeclarations,
    ["color-scheme", "light"]
  ];
};

const darkDeclarations = (name: ThemeName, source: PaletteSource): Declaration[] => {
  const surface = darkSurfaces();
  return [
    ["--color-primary", getThemeColor(name)],
    ["--color-primary-content", source.primaryContent],
    ["--color-base-100", surface.base100],
    ["--color-base-200", surface.base200],
    ["--color-base-300", surface.base300],
    ["--color-base-content", surface.baseContent],
    ["--archive-surface-canvas", surface.canvas],
    ["--archive-surface-sunken", "var(--color-base-300)"],
    ["--archive-surface-default", surface.default],
    ["--archive-surface-raised", surface.raised],
    ["--archive-surface-overlay", surface.overlay],
    ["--archive-text-strong", "var(--color-base-content)"],
    ["--archive-text-default", "color-mix(in oklab, var(--color-base-content) 90%, transparent)"],
    ["--archive-text-muted", "color-mix(in oklab, var(--color-base-content) 64%, transparent)"],
    ["--archive-border-subtle", "color-mix(in oklab, var(--color-base-content) 17%, transparent)"],
    ["--archive-border-default", "color-mix(in oklab, var(--color-base-content) 26%, transparent)"],
    ["--archive-accent-on-surface", source.accentOnSurface.dark ?? "var(--color-primary)"],
    ["--archive-focus-ring", "var(--archive-accent-on-surface)"],
    ["--archive-focus-offset", "var(--color-base-100)"],
    ...radiusDeclarations,
    ["color-scheme", "dark"]
  ];
};

type LinearRgb = readonly [red: number, green: number, blue: number];

const srgbToLinear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

const parseHex = (value: string): LinearRgb | null => {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (match === null) return null;
  const [red, green, blue] = match
    .slice(1)
    .map((hex) => srgbToLinear(Number.parseInt(hex, 16) / 255));
  return [red!, green!, blue!];
};

const parseOklch = (value: string): LinearRgb | null => {
  const match = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(value);
  if (match === null) return null;
  const [lightness, chroma, hue] = match.slice(1).map(Number) as [number, number, number];
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness / 100 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness / 100 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness / 100 - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (channel: number): number => Math.min(1, Math.max(0, channel));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
};

const linearToSrgb = (channel: number): number =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;

const parseColor = (color: string): LinearRgb => {
  const rgb = parseHex(color) ?? parseOklch(color);
  if (rgb === null) throw new Error(`Unsupported colour: ${color}`);
  return rgb;
};

const srgbToHex = (rgb: readonly number[]): string =>
  `#${rgb
    .map((channel) =>
      Math.round(Math.min(1, Math.max(0, channel)) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

/** A `#rrggbb` or `oklch(L% C H)` colour as `#rrggbb`, as `design-tokens.json` records it. */
export const toHex = (color: string): string => srgbToHex(parseColor(color).map(linearToSrgb));

/**
 * `bg-primary/10` over a surface as a `#rrggbb` colour, composited the way the browser does
 * (in gamma-encoded sRGB), for the contrast checks of accent text on a primary-tinted chip.
 */
export const primaryTint = (primary: string, surface: string, amount = 0.1): string => {
  const top = parseColor(primary).map(linearToSrgb);
  const bottom = parseColor(surface).map(linearToSrgb);
  return srgbToHex(top.map((channel, index) => channel * amount + bottom[index]! * (1 - amount)));
};

/** Every palette's light and dark scheme as concrete colours. */
export const themePalettes: Readonly<Record<ThemeName, ThemePalette>> = Object.fromEntries(
  themeNames.map((name) => {
    const source = paletteSources[name];
    const primary = getThemeColor(name);
    const light = lightSurfaces(source.hue);
    const dark = darkSurfaces(source.hue);
    const palette: ThemePalette = {
      light: {
        primary,
        primaryContent: source.primaryContent,
        accentOnSurface: source.accentOnSurface.light ?? primary,
        // Default and overlay are base-100; raised mixes base-100 (white) with white.
        surfaces: {
          base100: light.base100,
          base200: light.base200,
          base300: light.base300,
          canvas: light.canvas,
          sunken: light.sunken,
          primaryTint: primaryTint(primary, light.base100)
        }
      },
      dark: {
        primary,
        primaryContent: source.primaryContent,
        accentOnSurface: source.accentOnSurface.dark ?? primary,
        surfaces: {
          base100: dark.base100,
          base200: dark.base200,
          base300: dark.base300,
          canvas: dark.canvas,
          default: dark.default,
          raised: dark.raised,
          overlay: dark.overlay,
          primaryTint: primaryTint(primary, dark.base100)
        }
      }
    };
    return [name, palette];
  })
) as Record<ThemeName, ThemePalette>;

const renderBlock = (selectors: readonly string[], declarations: Declaration[]): string =>
  `${selectors.join(",\n")} {\n${declarations
    .map(([property, value]) => `  ${property}: ${value};`)
    .join("\n")}\n}\n`;

/**
 * The contents of `packages/ui-tokens/src/palettes.css`. The first palette is also the page
 * default: `:root` without `data-theme` (or with an unknown one) is Miku, light or dark.
 */
export const renderPalettesCss = (): string => {
  const [defaultName] = themeNames;
  const blocks = themeNames.flatMap((name) => {
    const source = paletteSources[name];
    const isDefault = name === defaultName;
    return [
      renderBlock(
        isDefault ? [":root", `:root[data-theme="${name}"]`] : [`:root[data-theme="${name}"]`],
        lightDeclarations(name, source)
      ),
      renderBlock(
        isDefault
          ? [":root.dark", `:root.dark[data-theme="${name}"]`]
          : [`:root.dark[data-theme="${name}"]`],
        darkDeclarations(name, source)
      )
    ];
  });
  return [
    "/* Generated from packages/ui-shell/src/theme-palettes.ts by `pnpm palettes:generate`; do not",
    "   edit by hand. Shared Prismatic Archive palettes, one per Virtual Singer. Apps own their",
    "   preference state. */",
    blocks.join("")
  ].join("\n");
};

const relativeLuminance = ([red, green, blue]: LinearRgb): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

/** The WCAG 2 contrast ratio of two `#rrggbb` or `oklch(L% C H)` colours. */
export const contrastRatio = (first: string, second: string): number => {
  const [lighter, darker] = [first, second]
    .map((color) => relativeLuminance(parseColor(color)))
    .sort((a, b) => b - a) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
};
