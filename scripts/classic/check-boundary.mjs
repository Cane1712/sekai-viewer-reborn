// Checks that Reborn code never imports classic code, so the Reborn apps build, run and test
// the same with or without the classic skin. See docs/classic-skin/README.md.
//
//   node scripts/classic/check-boundary.mjs

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Reborn code: upstream's apps and packages with their configuration files and tests, its
 * scripts and tests, and the repository's own configuration files.
 */
const REBORN_SOURCE = [/^[^/]+$/, /^apps\/[^/]+\//, /^packages\/[^/]+\//, /^scripts\//, /^test\//];
/** Classic code inside those folders. A classic project's own configuration may use the kit. */
const CLASSIC_OWNED = [/^apps\/[^/]+\/classic\//, /^packages\/ui-classic\//, /^scripts\/classic\//];
const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs",
  ".svelte",
  ".css"
]);

// The specifier of an import, re-export, dynamic import, `require`, `@import` or `@source`.
// `\s*` spans line breaks, so a statement split over lines is found too. `@source not
// "../classic"` does not match: `not` stands between the keyword and the quote, and that line is
// how Tailwind is told to skip classic files.
const IMPORT_SPECIFIER =
  /(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\(|@import|@source)\s*["']([^"'\n]+)["']/g;
const CLASSIC_PACKAGE = /^(?:@platform\/ui-classic(?:\/|$)|#classic\/)/;
/** Classic folders, as repository paths. */
const CLASSIC_FOLDER = /^(?:packages\/ui-classic|apps\/[^/]+\/classic)(?:\/|$)/;

export const isRebornSource = (file) =>
  REBORN_SOURCE.some((pattern) => pattern.test(file)) &&
  !CLASSIC_OWNED.some((pattern) => pattern.test(file)) &&
  SOURCE_EXTENSIONS.has(path.extname(file));

/** Whether `specifier`, imported from the repository file `file`, names classic code. */
const isClassicTarget = (file, specifier) => {
  if (CLASSIC_PACKAGE.test(specifier)) return true;
  if (!/^\.\.?(?:\/|$)/.test(specifier)) return false;
  return CLASSIC_FOLDER.test(path.posix.join(path.posix.dirname(file), specifier));
};

/** @returns {string[]} one problem per Reborn file that imports classic code */
export const findClassicImports = (files, read) => {
  const problems = [];
  for (const file of files.filter(isRebornSource)) {
    const text = read(file);
    const match = [...text.matchAll(IMPORT_SPECIFIER)].find(([, specifier]) =>
      isClassicTarget(file, specifier)
    );
    if (match) {
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`Reborn code imports classic code: ${file}:${line}`);
    }
  }
  return problems;
};

const main = () => {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024
  })
    .split("\n")
    // `--cached` still lists a tracked file deleted from the working tree.
    .filter((file) => file !== "" && existsSync(path.join(repoRoot, file)));
  const problems = findClassicImports(files, (file) =>
    readFileSync(path.join(repoRoot, file), "utf8")
  );
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    console.error(`\n${problems.length} boundary problem(s). See docs/classic-skin/README.md.`);
    process.exit(1);
  }
  console.log(
    `Classic skin boundary holds: ${files.filter(isRebornSource).length} Reborn file(s), none imports classic code.`
  );
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
