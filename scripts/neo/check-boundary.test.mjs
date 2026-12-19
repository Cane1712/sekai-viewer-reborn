import assert from "node:assert/strict";
import { test } from "node:test";
import { findOtherAppImports, isNeoSource } from "./check-boundary.mjs";

const problemsIn = (sources) => findOtherAppImports(Object.keys(sources), (file) => sources[file]);

test("Neo source is the code under apps/sekai-viewer-neo", () => {
  assert.equal(isNeoSource("apps/sekai-viewer-neo/src/routes/+layout.svelte"), true);
  assert.equal(isNeoSource("apps/sekai-viewer-neo/vite.config.ts"), true);
  assert.equal(isNeoSource("apps/sekai-viewer-neo/src/app.html"), true);
  assert.equal(isNeoSource("apps/sekai-viewer-neo/static/favicon.svg"), false);
  assert.equal(isNeoSource("apps/content-site/src/routes/+layout.svelte"), false);
});

test("an import of another app, by path or by package, is a problem", () => {
  const problems = problemsIn({
    "apps/sekai-viewer-neo/src/lib/a.ts": 'import { x } from "../../../content-site/src/lib/x.js";',
    "apps/sekai-viewer-neo/src/lib/b.svelte":
      '<script>\n  import Card from "@apps/content-site/card";\n</script>',
    "apps/sekai-viewer-neo/src/lib/c.ts":
      'const m = await import(\n  "../../../tools-site/src/m.js"\n);',
    "apps/sekai-viewer-neo/src/app.css": '@source "../../content-site/src";'
  });
  assert.deepEqual(problems, [
    "Neo imports another app's code: apps/sekai-viewer-neo/src/lib/a.ts:1",
    "Neo imports another app's code: apps/sekai-viewer-neo/src/lib/b.svelte:2",
    "Neo imports another app's code: apps/sekai-viewer-neo/src/lib/c.ts:1",
    "Neo imports another app's code: apps/sekai-viewer-neo/src/app.css:1"
  ]);
});

test("Neo's own files, packages and shared tests are allowed", () => {
  const problems = problemsIn({
    "apps/sekai-viewer-neo/src/lib/a.ts": 'import { b } from "./b.js";\nimport "#lib/c.js";',
    "apps/sekai-viewer-neo/src/lib/d.ts": 'import { isRegion } from "@platform/sekai-domain";',
    "apps/sekai-viewer-neo/vitest.config.ts":
      'import { aliases } from "../../test/vitest-env-aliases.mjs";',
    "apps/sekai-viewer-neo/src/app.css": '@source "../../../packages/ui-shell/src";',
    "apps/sekai-viewer-neo/src/routes/x.ts": 'import y from "../../../sekai-viewer-neo/src/y.js";'
  });
  assert.deepEqual(problems, []);
});
