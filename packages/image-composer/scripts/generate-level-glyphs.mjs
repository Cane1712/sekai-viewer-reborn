#!/usr/bin/env node
/**
 * Draws the level text's glyphs (`L`, `v`, `.`, `0`–`9`) in white FOT-RodinNTLG Pro EB, the font
 * the game draws a card's level with, into `src/assets/level-glyphs/` and writes their metrics to
 * `src/assets/level-glyphs/metrics.ts`.
 *
 * The font is the game's own and is not distributed with this repository: pass the path of a
 * `FOT-RodinNTLGPro-EB.otf` taken from the game's files, kept outside the repository. Run it by
 * hand, from `packages/image-composer`, on a host whose sharp draws text with a font file (macOS
 * with the prebuilt sharp does, through its fontconfig backend, which the script selects):
 *
 *   node scripts/generate-level-glyphs.mjs /path/outside/the/repo/FOT-RodinNTLGPro-EB.otf
 *   pnpm exec prettier --write src/assets/level-glyphs
 *
 * It is not part of the build or the tests.
 *
 * The metrics are in the units of the game's 35-point sampling size (one unit is a canvas pixel
 * at font size 35). The advances and glyph boxes are the game's (JP 7.1.1 font asset, see
 * `GAME_METRICS`); `7` and `.` are not in the game's static atlas, so their boxes are measured
 * from the font and the `.` advance is read from the font's `hmtx` table. Each sprite is drawn
 * with its pen at a whole pixel, `SPRITE_SCALE` pixels to the unit, and cut to its ink, so its
 * box from the pen and the baseline is exact. The script also measures every glyph's ink at
 * `MEASURE_SCALE` pixels to the unit and prints how far it is from the game's box.
 */
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = join(PACKAGE_DIR, "src/assets/level-glyphs");
if (process.argv[2] === undefined) {
  throw new Error("Pass the path of FOT-RodinNTLGPro-EB.otf (not part of this repository).");
}
const FONT_FILE = resolve(process.argv[2]);
const FAMILY = "FOT-RodinNTLG Pro";
/** The game's sampling size: the metrics' unit is a pixel at this size. */
const UNITS = 35;
/** Sprite pixels to the unit: 70 pixels to the em, 2.5 times the deck card's 28. */
const SPRITE_SCALE = 2;
/** Measuring pixels to the unit, the 1/64 steps the game's metrics are given in. */
const MEASURE_SCALE = 64;
/** A glyph box from the game further than this from the drawn ink is reported. */
const TOLERANCE = 0.3;

/**
 * Game (JP 7.1.1): advance, bearing X, bearing Y (the glyph's top above the baseline), width and
 * height at 35 points. The game applies no pair kerning to these glyphs.
 */
const GAME_METRICS = {
  L: [22.1875, 3.07812, 27.29688, 18.0625, 27.29688],
  v: [20.09375, -0.3125, 19.45312, 20.71875, 19.45312],
  0: [24.15625, 1.46875, 28.03125, 21.25, 28.76562],
  1: [24.15625, 3.84375, 27.29688, 12.98438, 27.29688],
  2: [24.15625, 2.5625, 28.03125, 19.73438, 28.03125],
  3: [24.15625, 1.01562, 28.03125, 20.92188, 28.76562],
  4: [24.15625, 1.21875, 27.29688, 21.8125, 27.29688],
  5: [24.15625, 1.57812, 27.29688, 21.03125, 28.03125],
  6: [24.15625, 1.40625, 28.03125, 21.3125, 28.76562],
  8: [24.15625, 1.29688, 28.03125, 21.5625, 28.76562],
  9: [24.15625, 1.1875, 28.03125, 21.3125, 28.76562]
};
/** Game: the space's advance; the digits are tabular, so `7` takes theirs. */
const SPACE_ADVANCE = 12.07812;
const DIGIT_ADVANCE = 24.15625;
const GLYPHS = [
  ["L", "L"],
  ["v", "v"],
  [".", "dot"],
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), String(digit)])
];

/** The advance of `char` in units, read from the font's `cmap` (format 4) and `hmtx` tables. */
const readFontAdvance = (font, char) => {
  const tables = new Map();
  for (let index = 0; index < font.readUInt16BE(4); index += 1) {
    const record = 12 + index * 16;
    tables.set(font.toString("latin1", record, record + 4), font.readUInt32BE(record + 8));
  }
  const unitsPerEm = font.readUInt16BE(tables.get("head") + 18);
  const metricCount = font.readUInt16BE(tables.get("hhea") + 34);
  const cmap = tables.get("cmap");
  const code = char.codePointAt(0);
  let glyphId = 0;
  for (let index = 0; index < font.readUInt16BE(cmap + 2) && glyphId === 0; index += 1) {
    const subtable = cmap + font.readUInt32BE(cmap + 8 + index * 8);
    if (font.readUInt16BE(subtable) !== 4) continue;
    const segments = font.readUInt16BE(subtable + 6) / 2;
    const ends = subtable + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const offsets = deltas + segments * 2;
    for (let segment = 0; segment < segments; segment += 1) {
      const start = font.readUInt16BE(starts + segment * 2);
      if (code < start || code > font.readUInt16BE(ends + segment * 2)) continue;
      const delta = font.readUInt16BE(deltas + segment * 2);
      const offsetAt = offsets + segment * 2;
      const offset = font.readUInt16BE(offsetAt);
      const id = offset === 0 ? code : font.readUInt16BE(offsetAt + offset + (code - start) * 2);
      glyphId = id === 0 ? 0 : (id + delta) & 0xffff;
      break;
    }
  }
  if (glyphId === 0) throw new Error(`The font has no glyph for ${char}.`);
  const hmtx = tables.get("hmtx");
  const advance = font.readUInt16BE(hmtx + Math.min(glyphId, metricCount - 1) * 4);
  return (advance * UNITS) / unitsPerEm;
};

const configDir = await mkdtemp(join(tmpdir(), "level-glyphs-"));
const fontDir = join(configDir, "fonts");
await mkdir(fontDir);
await symlink(FONT_FILE, join(fontDir, basename(FONT_FILE)));
// The given font file is the only font, read through fontconfig (macOS sharp otherwise draws
// with Core Text, which does not see the file).
process.env.PANGOCAIRO_BACKEND = "fc";
process.env.FONTCONFIG_FILE = join(configDir, "fonts.conf");
await writeFile(
  process.env.FONTCONFIG_FILE,
  `<?xml version="1.0"?>\n<fontconfig><dir>${fontDir}</dir><cachedir>${join(configDir, "cache")}</cachedir></fontconfig>\n`
);
const { default: sharp } = await import("sharp");

/**
 * `char` drawn white with its pen at a whole pixel, `scale` pixels to the unit, cut to its ink:
 * the raw RGBA and the ink box in units, from the pen (`left`) and above the baseline (`top`).
 */
const draw = async (char, scale) => {
  const size = UNITS * scale;
  const pen = size / 2;
  const baseline = size;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 2}" height="${size * 1.5}"><text x="${pen}" y="${baseline}" font-family="${FAMILY}" font-weight="800" font-size="${size}" fill="#ffffff">${char}</text></svg>`;
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = Infinity;
  let right = -1;
  let top = Infinity;
  let bottom = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) throw new Error(`The font drew nothing for ${char}.`);
  if (left === 0 || top === 0 || right === info.width - 1 || bottom === info.height - 1) {
    throw new Error(`The glyph ${char} reaches the drawing's edge.`);
  }
  return {
    data,
    canvas: info,
    pixels: { left, top, width: right - left + 1, height: bottom - top + 1 },
    box: {
      left: (left - pen) / scale,
      top: (baseline - top) / scale,
      width: (right - left + 1) / scale,
      height: (bottom - top + 1) / scale
    }
  };
};

const fontBytes = await readFile(FONT_FILE);
const round = (value) => Math.round(value * 1e5) / 1e5;
await mkdir(OUTPUT_DIR, { recursive: true });
const metrics = {};
const report = [];
for (const [char, name] of GLYPHS) {
  const measured = (await draw(char, MEASURE_SCALE)).box;
  const game = GAME_METRICS[char];
  const [advance, bearingX, bearingY, width, height] = game ?? [
    char === "." ? round(readFontAdvance(fontBytes, char)) : DIGIT_ADVANCE,
    measured.left,
    measured.top,
    measured.width,
    measured.height
  ];
  if (game !== undefined) {
    const differences = {
      left: measured.left - bearingX,
      top: measured.top - bearingY,
      right: measured.left + measured.width - (bearingX + width),
      bottom: measured.top - measured.height - (bearingY - height)
    };
    const large = Object.entries(differences).filter(([, value]) => Math.abs(value) > TOLERANCE);
    report.push(
      `${char}: ink − game box ${Object.entries(differences)
        .map(([edge, value]) => `${edge} ${value.toFixed(3)}`)
        .join(", ")}${large.length > 0 ? "  <-- over " + TOLERANCE : ""}`
    );
  } else {
    report.push(`${char}: from the font, advance ${advance}, box ${JSON.stringify(measured)}`);
  }
  const sprite = await draw(char, SPRITE_SCALE);
  await sharp(sprite.data, { raw: { ...sprite.canvas, channels: 4 } })
    .extract(sprite.pixels)
    .png({ compressionLevel: 9 })
    .toFile(join(OUTPUT_DIR, `glyph_${name}.png`));
  metrics[char] = {
    name: `level-glyphs/glyph_${name}.png`,
    advance,
    bearingX,
    bearingY,
    width,
    height,
    sprite: sprite.box
  };
}
metrics[" "] = { advance: SPACE_ADVANCE };

await writeFile(
  join(OUTPUT_DIR, "metrics.ts"),
  `/**
 * Generated by \`scripts/generate-level-glyphs.mjs\`; do not edit. The level text's glyphs in
 * FOT-RodinNTLG Pro EB, in units of a canvas pixel at the game's 35-point sampling size
 * (\`LEVEL_GLYPH_UNITS\`): \`advance\` moves the pen, \`bearingX\`, \`bearingY\` (above the
 * baseline), \`width\` and \`height\` are the glyph's box. They are the game's (JP 7.1.1), except
 * \`7\` and \`.\`, which are not in its static atlas: their boxes were measured from the font, the
 * \`7\` takes the digits' tabular advance and the \`.\` advance was read from the font file. The
 * game applies no pair kerning. \`sprite\` is the bundled sprite's box from the pen and above the
 * baseline, drawn at \`LEVEL_GLYPH_SPRITE_SCALE\` pixels to the unit and cut to its ink.
 */
export const LEVEL_GLYPH_UNITS = ${UNITS};
export const LEVEL_GLYPH_SPRITE_SCALE = ${SPRITE_SCALE};
export const LEVEL_GLYPHS = ${JSON.stringify(metrics)} as const;
`
);
await rm(configDir, { recursive: true, force: true });
console.log(report.join("\n"));
console.log(`Wrote ${GLYPHS.length} glyphs to ${OUTPUT_DIR}`);
