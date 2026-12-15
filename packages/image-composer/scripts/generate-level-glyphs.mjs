#!/usr/bin/env node
/**
 * Draws the level text's glyphs (`L`, `v`, `.`, `0`–`9`) in white Roboto Bold into
 * `src/assets/level-glyphs/` and writes their metrics to `src/assets/level-glyphs/metrics.ts`.
 *
 * Run it by hand, from `packages/image-composer`, on a host whose sharp draws text with the font
 * (macOS with the prebuilt sharp does; the Linux CI and container builds of sharp 0.35.6 drew
 * boxes instead of glyphs, which is why the server no longer draws text itself):
 *
 *   node scripts/generate-level-glyphs.mjs [path/to/roboto-latin.woff2]
 *
 * The font defaults to the Roboto copy in `packages/ui-classic/src/fonts`. It is not part of the
 * build or the tests; run `pnpm exec prettier --write src/assets/level-glyphs` afterwards.
 *
 * How the metrics are measured: sharp crops a drawn text to its ink, so each glyph is drawn
 * between two `[` brackets, which reach above and below every glyph used here. The brackets give every
 * glyph the same top and height, so the glyphs line up when drawn side by side. A glyph's
 * advance is the width of `[g[` less that of `[[`, and the kerning of a pair `xy` is the width of
 * `[xy[` less those of `[x[` and `[y[` plus that of `[[`. Both are measured at ten times the
 * sprites' size for sub-pixel precision; the sprites are cut from the drawing at their own size.
 */
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = join(PACKAGE_DIR, "src/assets/level-glyphs");
const FONT_FILE = resolve(
  process.argv[2] ?? join(PACKAGE_DIR, "../ui-classic/src/fonts/roboto-latin.woff2")
);
/** Pixels to the em of the sprites: twice the deck card's 28, so every use scales them down. */
const EM = 56;
const MEASURE_SCALE = 10;
const GLYPHS = [
  ["L", "L"],
  ["v", "v"],
  [".", "dot"],
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), String(digit)])
];
const BAR = "[";

const configDir = await mkdtemp(join(tmpdir(), "level-glyphs-"));
// An empty fontconfig configuration: the given font file is the only font.
process.env.FONTCONFIG_FILE = join(configDir, "fonts.conf");
await writeFile(
  process.env.FONTCONFIG_FILE,
  `<?xml version="1.0"?>\n<fontconfig><cachedir>${join(configDir, "cache")}</cachedir></fontconfig>\n`
);

/** The text drawn in white, cropped to its ink, as raw RGBA. */
const draw = async (text, size) => {
  const escaped = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="white">${escaped}</span>`,
      font: `Roboto Bold ${size}`,
      fontfile: FONT_FILE,
      dpi: 72,
      rgba: true
    }
  })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

const widthAt = async (text, size) => (await draw(text, size)).width;

const measureSize = EM * MEASURE_SCALE;
const barsWidth = await widthAt(BAR + BAR, measureSize);
const measured = new Map();
for (const [char] of GLYPHS) {
  measured.set(char, await widthAt(BAR + char + BAR, measureSize));
}
const advance = (char) => (measured.get(char) - barsWidth) / MEASURE_SCALE;

const pairs = [
  ["L", "v"],
  ["v", "."],
  ...Array.from({ length: 10 }, (_, digit) => [".", String(digit)]),
  ...Array.from({ length: 100 }, (_, index) => [String(Math.floor(index / 10)), String(index % 10)])
];
const kerning = {};
for (const [first, second] of pairs) {
  const pair = await widthAt(BAR + first + second + BAR, measureSize);
  const kern = (pair - measured.get(first) - measured.get(second) + barsWidth) / MEASURE_SCALE;
  // Below 0.2 pixels at the sprites' size is measuring noise (one pixel at ten times the size).
  if (Math.abs(kern) >= 0.2) kerning[first + second] = Math.round(kern * 10) / 10;
}

const bars = await draw(BAR + BAR, EM);
const bar = await draw(BAR, EM);
/** Where a glyph's pen starts in `[g[`: the bracket's advance from its ink's left edge. */
const penX = bars.width - bar.width;
const alphaAt = (image, x, y) => image.data[(y * image.width + x) * 4 + 3];

await mkdir(OUTPUT_DIR, { recursive: true });
const metrics = {};
for (const [char, name] of GLYPHS) {
  const image = await draw(BAR + char + BAR, EM);
  if (image.height !== bars.height) {
    throw new Error(`The glyph ${char} reaches beyond the bars.`);
  }
  const columns = [];
  const rows = [];
  for (let x = bar.width; x < image.width - bar.width; x += 1) {
    for (let y = 0; y < image.height; y += 1) {
      if (alphaAt(image, x, y) > 0) {
        columns.push(x);
        rows.push(y);
      }
    }
  }
  const left = Math.min(...columns);
  const width = Math.max(...columns) - left + 1;
  await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    .extract({ left, top: 0, width, height: image.height })
    .png({ compressionLevel: 9 })
    .toFile(join(OUTPUT_DIR, `glyph_${name}.png`));
  metrics[char] = {
    name: `level-glyphs/glyph_${name}.png`,
    width,
    left: left - penX,
    advance: advance(char),
    inkTop: Math.min(...rows),
    inkBottom: Math.max(...rows) + 1
  };
}

await writeFile(
  join(OUTPUT_DIR, "metrics.ts"),
  `/**
 * Generated by \`scripts/generate-level-glyphs.mjs\`; do not edit. Each glyph's sprite is \`width\`
 * × \`LEVEL_GLYPH_HEIGHT\` pixels at \`LEVEL_GLYPH_EM\` pixels to the em, all sharing one top
 * edge. \`left\` places the sprite's left edge from the pen, \`advance\` moves the pen to the next
 * glyph (plus \`LEVEL_GLYPH_KERNING\` of the pair), and \`inkTop\`–\`inkBottom\` are the rows the
 * glyph's ink covers.
 */
export const LEVEL_GLYPH_EM = ${EM};
export const LEVEL_GLYPH_HEIGHT = ${bars.height};
export const LEVEL_GLYPHS = ${JSON.stringify(metrics)} as const;
export const LEVEL_GLYPH_KERNING: Readonly<Record<string, number>> = ${JSON.stringify(kerning)};
`
);
await rm(configDir, { recursive: true, force: true });
console.log(`Wrote ${GLYPHS.length} glyphs to ${OUTPUT_DIR}`);
