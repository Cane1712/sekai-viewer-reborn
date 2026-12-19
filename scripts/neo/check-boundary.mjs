#!/usr/bin/env node
// Checks that Sekai Viewer Neo (apps/sekai-viewer-neo) imports no other app's code: what it
// shares with the other sites lives in packages/*, so each app builds, runs and ships alone.
//
//   pnpm neo:check-boundary

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const NEO_FOLDER = "apps/sekai-viewer-neo/";
const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs",
  ".svelte",
  ".css",
  ".html"
]);

// The specifier of an import, re-export, dynamic import, `require`, `@import` or `@source`.
// `\s*` spans line breaks, so a statement split over lines is found too.
const IMPORT_SPECIFIER =
  /(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\(|@import|@source)\s*["']([^"'\n]+)["']/g;
/** An app's package (`@apps/content-site`) names another app's code. */
const APP_PACKAGE = /^@apps\/(?!sekai-viewer-neo(?:\/|$))/;

/** Neo's own files: its sources, tests and configuration. */
export const isNeoSource = (file) =>
  file.startsWith(NEO_FOLDER) && SOURCE_EXTENSIONS.has(path.extname(file));

/** Whether `specifier`, imported from the repository file `file`, names another app's code. */
const isOtherAppTarget = (file, specifier) => {
  if (APP_PACKAGE.test(specifier)) return true;
  if (!/^\.\.?(?:\/|$)/.test(specifier)) return false;
  const target = path.posix.join(path.posix.dirname(file), specifier);
  return /^apps\//.test(target) && !`${target}/`.startsWith(NEO_FOLDER);
};

/** @returns {string[]} one problem per Neo file that imports another app's code */
export const findOtherAppImports = (files, read) => {
  const problems = [];
  for (const file of files.filter(isNeoSource)) {
    const text = read(file);
    const match = [...text.matchAll(IMPORT_SPECIFIER)].find(([, specifier]) =>
      isOtherAppTarget(file, specifier)
    );
    if (match) {
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`Neo imports another app's code: ${file}:${line}`);
    }
  }
  return problems;
};

const main = () => {
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", NEO_FOLDER],
    { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  )
    .split("\n")
    // `--cached` still lists a tracked file deleted from the working tree.
    .filter((file) => file !== "" && existsSync(path.join(repoRoot, file)));
  const problems = findOtherAppImports(files, (file) =>
    readFileSync(path.join(repoRoot, file), "utf8")
  );
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    console.error(`\n${problems.length} boundary problem(s): move shared code to packages/*.`);
    process.exit(1);
  }
  console.log(
    `Neo boundary holds: ${files.filter(isNeoSource).length} Neo file(s), none imports another app.`
  );
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
