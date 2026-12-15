import assert from "node:assert/strict";
import { test } from "node:test";
import { findClassicImports, isRebornSource } from "./check-boundary.mjs";

const problemsIn = (sources) => findClassicImports(Object.keys(sources), (file) => sources[file]);

test("Reborn source is upstream's apps, packages, scripts and tests, not the classic folders", () => {
  assert.equal(isRebornSource("apps/content-site/src/routes/+layout.svelte"), true);
  assert.equal(isRebornSource("packages/ui-shell/src/skin-switch.ts"), true);
  assert.equal(isRebornSource("scripts/build.mjs"), true);
  assert.equal(isRebornSource("test/e2e/home.spec.ts"), true);
  assert.equal(isRebornSource("apps/content-site/classic/src/routes/+layout.svelte"), false);
  assert.equal(isRebornSource("packages/ui-classic/src/index.ts"), false);
  assert.equal(isRebornSource("scripts/classic/check-route-parity.mjs"), false);
  assert.equal(isRebornSource("apps/content-site/src/lib/data.json"), false);
});

test("Reborn configuration and tests outside the source folders are Reborn code too", () => {
  assert.equal(isRebornSource("apps/content-site/vite.config.ts"), true);
  assert.equal(isRebornSource("apps/tools-site/vitest.config.ts"), true);
  assert.equal(isRebornSource("apps/media-lab-site/playwright.config.ts"), true);
  assert.equal(isRebornSource("apps/content-site/tests/home.spec.ts"), true);
  assert.equal(isRebornSource("packages/sekai-api-sdk/eslint.config.mjs"), true);
  assert.equal(isRebornSource("packages/sekai-api-sdk/scripts/generate-sdk.mjs"), true);
  assert.equal(isRebornSource("eslint.config.mjs"), true);
  assert.equal(isRebornSource("apps/content-site/classic/vite.config.ts"), false);
  assert.equal(isRebornSource("packages/ui-classic/vitest.config.ts"), false);

  const problems = problemsIn({
    "apps/a/vite.config.ts": 'import { classicBuild } from "@platform/ui-classic/vite";',
    "apps/a/vitest.config.ts": 'import config from "./classic/vitest.config.ts";',
    "packages/ui-shell/vitest.config.ts": 'import "../ui-classic/vitest.config.ts";',
    "eslint.config.mjs": 'import classic from "./apps/a/classic/eslint.config.mjs";',
    "apps/a/classic/vite.config.ts": 'import { classicBuild } from "@platform/ui-classic/vite";'
  });
  assert.deepEqual(problems, [
    "Reborn code imports classic code: apps/a/vite.config.ts:1",
    "Reborn code imports classic code: apps/a/vitest.config.ts:1",
    "Reborn code imports classic code: packages/ui-shell/vitest.config.ts:1",
    "Reborn code imports classic code: eslint.config.mjs:1"
  ]);
});

test("every form of import of classic code is found, with its line", () => {
  const problems = problemsIn({
    "apps/a/src/static.ts": 'import X from "@platform/ui-classic";',
    "apps/a/src/side-effect.ts": 'import "@platform/ui-classic/classic.css";',
    "apps/a/src/reexport.ts": 'export { b } from "../classic/src/lib/b.js";',
    "apps/a/src/alias.ts": "import { f } from '#classic/paths.js';",
    "apps/a/src/dynamic.ts": 'const kit = await import("@platform/ui-classic");',
    "apps/a/src/multi-export.ts": 'const a = 1;\nexport { X } from\n"@platform/ui-classic";',
    "apps/a/src/multi-dynamic.ts": 'await import(\n  "@platform/ui-classic"\n);',
    "apps/a/src/styles.css": '@import "@platform/ui-classic/classic.css";',
    "apps/a/src/app.css": '@import "tailwindcss";\n@source "../classic";'
  });
  assert.deepEqual(problems, [
    "Reborn code imports classic code: apps/a/src/static.ts:1",
    "Reborn code imports classic code: apps/a/src/side-effect.ts:1",
    "Reborn code imports classic code: apps/a/src/reexport.ts:1",
    "Reborn code imports classic code: apps/a/src/alias.ts:1",
    "Reborn code imports classic code: apps/a/src/dynamic.ts:1",
    "Reborn code imports classic code: apps/a/src/multi-export.ts:2",
    "Reborn code imports classic code: apps/a/src/multi-dynamic.ts:1",
    "Reborn code imports classic code: apps/a/src/styles.css:1",
    "Reborn code imports classic code: apps/a/src/app.css:2"
  ]);
});

test("relative paths are resolved against the importing file", () => {
  const problems = problemsIn({
    "packages/ui-shell/src/bad.ts":
      'import { a } from "./a.js";\nimport { withBase } from "../../ui-classic/src/paths";',
    "packages/ui-shell/src/reexport.ts": 'export * from "../../ui-classic/src/index.ts";',
    "apps/a/src/lib/other-app.ts": 'import { c } from "../../../b/src/../classic/src/lib/c.js";',
    "test/e2e/kit.spec.ts": 'import "../../packages/ui-classic/src/classic.css";'
  });
  assert.deepEqual(problems, [
    "Reborn code imports classic code: packages/ui-shell/src/bad.ts:2",
    "Reborn code imports classic code: packages/ui-shell/src/reexport.ts:1",
    "Reborn code imports classic code: apps/a/src/lib/other-app.ts:1",
    "Reborn code imports classic code: test/e2e/kit.spec.ts:1"
  ]);
});

test("excluding classic files from Tailwind, classic code and prose mentions are allowed", () => {
  const problems = problemsIn({
    "apps/a/src/app.css": '@import "tailwindcss";\n@source not "../classic";',
    "apps/a/classic/src/lib/d.ts": 'import Y from "@platform/ui-classic";',
    "packages/ui-classic/src/nav.ts": 'import { x } from "#classic/nav.js";',
    "apps/a/src/lib/songs.ts": 'import { c } from "#lib/classic-songs.js";',
    "apps/a/src/lib/list.ts": 'import { c } from "./classic-songs.js";\nimport "../classic.css";',
    "packages/ui-shell/src/kit.ts": 'import { x } from "../../ui-classic-extra/src/x.js";',
    "packages/ui-shell/src/skin-switch.ts":
      '// The classic build (@platform/ui-classic) links back here.\nconst label = "@platform/ui-classic";',
    "docs/readme.md": 'import X from "@platform/ui-classic";'
  });
  assert.deepEqual(problems, []);
});
