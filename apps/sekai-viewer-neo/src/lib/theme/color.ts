// Color math for theme palettes: sRGB hex ⇄ OKLCH, gamut fitting and WCAG contrast. Pure
// functions, so the palette rules can be tested for every seed color.

export type Rgb = readonly [number, number, number];
export type Oklch = { readonly l: number; readonly c: number; readonly h: number };

const HEX = /^#?([0-9a-f]{6})$/i;

/** `#rrggbb` (lower case) for a hex string with or without `#`, or null when it is not one. */
export const normalizeHex = (value: string): string | null => {
  const match = HEX.exec(value.trim());
  return match ? `#${match[1].toLowerCase()}` : null;
};

export const hexToRgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};

export const rgbToHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b]
    .map((channel) =>
      Math.round(Math.min(1, Math.max(0, channel)) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

const toLinear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
const fromLinear = (channel: number): number =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;

export const rgbToOklch = (rgb: Rgb): Oklch => {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(A, B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
};

/** Linear-light sRGB for an OKLCH color, possibly outside [0, 1] when out of gamut. */
const oklchToLinear = ({ l: L, c, h }: Oklch): Rgb => {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
};

const inGamut = (rgb: Rgb): boolean =>
  rgb.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4);

/** The color at lightness `l` with the hue of `color` and as much of its chroma as sRGB holds. */
export const toneAt = (color: Oklch, l: number): string => {
  const lightness = Math.min(1, Math.max(0, l));
  let low = 0;
  let high = color.c;
  if (inGamut(oklchToLinear({ l: lightness, c: high, h: color.h }))) low = high;
  else {
    for (let step = 0; step < 24; step += 1) {
      const mid = (low + high) / 2;
      if (inGamut(oklchToLinear({ l: lightness, c: mid, h: color.h }))) low = mid;
      else high = mid;
    }
  }
  return rgbToHex(
    oklchToLinear({ l: lightness, c: low, h: color.h }).map(fromLinear) as unknown as Rgb
  );
};

export const relativeLuminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2 contrast ratio between two colors. */
export const contrast = (a: string, b: string): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/**
 * The tone of `color` closest to `start` lightness that reaches `ratio` against every color in
 * `against`, moving darker (`direction: -1`) or lighter (`1`).
 */
export const toneWithContrast = (
  color: Oklch,
  start: number,
  against: readonly string[],
  ratio: number,
  direction: 1 | -1
): string => {
  for (let l = start; l >= 0 && l <= 1; l += direction * 0.005) {
    const tone = toneAt(color, l);
    if (against.every((other) => contrast(tone, other) >= ratio)) return tone;
  }
  return direction === -1 ? "#000000" : "#ffffff";
};

/** Perceptual distance between two colors (OKLab), about 0.1 for a clearly visible step. */
export const colorDistance = (a: string, b: string): number => {
  const x = rgbToOklch(hexToRgb(a));
  const y = rgbToOklch(hexToRgb(b));
  const ax = x.c * Math.cos((x.h * Math.PI) / 180);
  const ay = x.c * Math.sin((x.h * Math.PI) / 180);
  const bx = y.c * Math.cos((y.h * Math.PI) / 180);
  const by = y.c * Math.sin((y.h * Math.PI) / 180);
  return Math.hypot(x.l - y.l, ax - bx, ay - by);
};
