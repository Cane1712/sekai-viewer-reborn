// Writes packages/ui-tokens/src/palettes.css from packages/ui-shell/src/theme-palettes.ts,
// the palettes' single source of truth. A ui-shell test fails while the two disagree.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const source = fileURLToPath(
  new URL("../../packages/ui-shell/src/theme-palettes.ts", import.meta.url)
);
const target = fileURLToPath(new URL("../../packages/ui-tokens/src/palettes.css", import.meta.url));

const { module } = await runnerImport(source);
await writeFile(target, module.renderPalettesCss());
console.log(`Wrote ${target}`);
