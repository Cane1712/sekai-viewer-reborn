import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildStaticImportCheckScript,
  extractStaticImportSpecifiers,
  findSvelteKitImmutableAssetUrl,
  formatUnresolvedStaticImports,
  getPackageName,
  getSmokeContainerUrl,
  isRuntimePackageSpecifier,
  smokePort,
  supportedApps,
  validateSmokeArguments
} from "./verify-docker-image.mjs";

test("accepts only fixed app names and numeric local CI image tags", () => {
  for (const app of supportedApps) {
    const image = `sekai-viewer-${app}:ci-40880256037-1`;
    assert.deepEqual(validateSmokeArguments(app, image), { app, image });
  }

  assert.throws(
    () => validateSmokeArguments("../../app", "sekai-viewer-../../app:ci-1-1"),
    /Expected an app from/
  );
  assert.throws(
    () => validateSmokeArguments("content-site", "sekai-viewer-content-site:ci-1-1/other"),
    /numeric run ID and attempt/
  );
  assert.throws(
    () => validateSmokeArguments("content-site", "sekai-viewer-content-site:ci-1-1-extra"),
    /numeric run ID and attempt/
  );
  assert.throws(
    () => validateSmokeArguments("account-site", undefined),
    /numeric run ID and attempt/
  );
});

test("finds Kit 3 relative immutable assets in actual SSR link markup", () => {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <link href="./_app/immutable/entry/start.DvPAjCZb.js" rel="modulepreload">
    <link href="./_app/immutable/assets/regions.DWBwJ0gC.css" rel="stylesheet">
  </head>
</html>`;

  assert.equal(
    findSvelteKitImmutableAssetUrl(html, "http://172.18.0.2:3000")?.href,
    "http://172.18.0.2:3000/_app/immutable/entry/start.DvPAjCZb.js"
  );
});

test("accepts same-origin absolute and single-quoted static asset attributes", () => {
  const html = "<script src='/_app/immutable/chunks/app.CSsH-SR-.js'></script>";

  assert.equal(
    findSvelteKitImmutableAssetUrl(html, "http://127.0.0.1:3000")?.href,
    "http://127.0.0.1:3000/_app/immutable/chunks/app.CSsH-SR-.js"
  );
});

test("rejects external, traversal, non-immutable, and non-resource references", () => {
  const baseUrl = "http://172.18.0.2:3000";
  const invalidHtml = [
    '<link href="https://cdn.example/_app/immutable/entry/start.js" rel="modulepreload">',
    '<script src="./_app/immutable/../entry/start.js"></script>',
    '<link href="/favicon.svg" rel="icon"/>',
    '<script src="./_app/immutable/entry/start.js?cache=1"></script>',
    '<script src="./_app/immutable/entry/start.js#fragment"></script>',
    '<p>href="./_app/immutable/entry/start.js"</p>',
    '<link href="./_app/immutable/assets/logo.svg" rel="preload">'
  ];

  for (const html of invalidHtml) {
    assert.equal(findSvelteKitImmutableAssetUrl(html, baseUrl), null, html);
  }
});

test("targets a live app on its private smoke-network address and runtime port", () => {
  const inspection = {
    State: { Running: true, Status: "running", ExitCode: 0 },
    NetworkSettings: {
      Networks: { "sekai-viewer-smoke-test": { IPAddress: "172.19.0.2" } }
    }
  };

  assert.equal(smokePort, 3000);
  assert.equal(
    getSmokeContainerUrl(inspection, "content-site", "sekai-viewer-smoke-test"),
    "http://172.19.0.2:3000"
  );
});

test("reports an exited container before HTTP probing", () => {
  const inspection = {
    State: { Running: false, Status: "exited", ExitCode: 1, Error: "startup failed" },
    NetworkSettings: { Networks: {} }
  };

  assert.throws(
    () => getSmokeContainerUrl(inspection, "content-site", "sekai-viewer-smoke-test"),
    /content-site container is not running \(status=exited, exitCode=1, error=startup failed\)/
  );
});

test("rejects missing or non-private smoke-network addresses", () => {
  const runningContainer = (address) => ({
    State: { Running: true },
    NetworkSettings: {
      Networks: { "sekai-viewer-smoke-test": { IPAddress: address } }
    }
  });

  assert.throws(
    () =>
      getSmokeContainerUrl(runningContainer("8.8.8.8"), "tools-site", "sekai-viewer-smoke-test"),
    /no private IPv4 address/
  );
  assert.throws(
    () => getSmokeContainerUrl(runningContainer(""), "tools-site", "missing-network"),
    /no private IPv4 address/
  );
});

test("extracts line-leading static imports and re-exports from adapter-node output", () => {
  const source = `import { TagLib } from "taglib-wasm";
import process from "node:process";
import * as devalue from 'devalue';
import defaultExport, {
  named as alias
} from "@scope/multi-line";
import "side-effect-only";
export { value } from "re-exported";
export * as namespace from "re-exported-namespace";
import { local } from "../chunks/local.js";
export { local };
export const fromValue = "not-a-module";
`;

  assert.deepEqual(extractStaticImportSpecifiers(source), [
    "taglib-wasm",
    "node:process",
    "devalue",
    "@scope/multi-line",
    "side-effect-only",
    "re-exported",
    "re-exported-namespace",
    "../chunks/local.js"
  ]);
});

test("ignores import-like comments, string literals, and dynamic imports", () => {
  const source = `/**
*   "mdi:clock-start"       → import clockStart from "@iconify-icons/mdi/clock-start"
*/
// import ignored from "line-comment"
const manifest = {
		"taglib-wasm": "^2.0.0"
};
const text = 'import quoted from "string-literal"';
const howler = await import("howler");
	import("indented-dynamic");
import("line-leading-dynamic");
const url = import.meta.url;
`;

  assert.deepEqual(extractStaticImportSpecifiers(source), []);
});

test("keeps only package specifiers that must resolve from node_modules", () => {
  for (const specifier of ["taglib-wasm", "@msgpack/msgpack", "devalue/stringify", "test"]) {
    assert.equal(isRuntimePackageSpecifier(specifier), true, specifier);
  }

  for (const specifier of [
    "node:fs",
    "node:test",
    "fs",
    "fs/promises",
    "./server/index.js",
    "../chunks/a.js",
    "/app/build/handler.js",
    "#app/internal",
    "data:text/javascript,export{}",
    "file:///app/build/index.js"
  ]) {
    assert.equal(isRuntimePackageSpecifier(specifier), false, specifier);
  }
});

test("names the app, specifier, and importing file for unresolved imports", () => {
  assert.equal(
    formatUnresolvedStaticImports("content-site", [
      {
        specifier: "taglib-wasm",
        file: "/app/build/server/entries/endpoints/event/_region_/_id_/bgm/_server.ts.js",
        code: "ERR_MODULE_NOT_FOUND"
      }
    ]),
    [
      "content-site image cannot resolve 1 static server import(s):",
      '  "taglib-wasm" imported by /app/build/server/entries/endpoints/event/_region_/_id_/bgm/_server.ts.js (ERR_MODULE_NOT_FOUND)'
    ].join("\n")
  );
});

test("reads the package name from a specifier with a subpath", () => {
  assert.equal(getPackageName("taglib-wasm"), "taglib-wasm");
  assert.equal(getPackageName("devalue/stringify"), "devalue");
  assert.equal(getPackageName("@msgpack/msgpack"), "@msgpack/msgpack");
  assert.equal(getPackageName("@scope/name/sub/path"), "@scope/name");
});

const runImportCheck = (packages) => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "import-check-")));
  try {
    const write = (file, content) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write("build/index.js", 'import "./server/index.js";\n');
    write(
      "build/server/entries/endpoint.js",
      'import { tag } from "tagger";\nconst lazy = () => import("browser-only");\n'
    );
    for (const [name, dependencies] of Object.entries(packages)) {
      write(
        `node_modules/${name}/package.json`,
        JSON.stringify({ name, type: "module", exports: "./index.js", dependencies })
      );
      write(`node_modules/${name}/index.js`, "export const tag = 1;\n");
    }

    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        buildStaticImportCheckScript("content-site", path.join(root, "build"))
      ],
      { cwd: root, encoding: "utf8" }
    );
    return { root, status: result.status, stdout: result.stdout, stderr: result.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test("the in-container check passes when imports and their dependencies exist", () => {
  const result = runImportCheck({ tagger: { "@scope/codec": "^1.0.0" }, "@scope/codec": {} });

  assert.equal(result.status, 0, result.stderr);
  assert.match(
    result.stdout,
    /1 static package import\(s\) in 2 server file\(s\) resolved, 2 package\(s\) present/
  );
});

test("the in-container check fails on a missing static import", () => {
  const result = runImportCheck({});

  assert.equal(result.status, 1);
  assert.match(result.stderr, /content-site image cannot resolve 1 static server import\(s\):/);
  assert.ok(
    result.stderr.includes(
      `"tagger" imported by ${path.join(result.root, "build/server/entries/endpoint.js")} (ERR_MODULE_NOT_FOUND)`
    ),
    result.stderr
  );
  assert.doesNotMatch(result.stderr, /browser-only/);
});

test("the in-container check fails on a missing dependency of a resolved package", () => {
  const result = runImportCheck({ tagger: { "@scope/codec": "^1.0.0" } });

  assert.equal(result.status, 1);
  assert.ok(
    result.stderr.includes(
      `"@scope/codec" imported by ${path.join(result.root, "node_modules/tagger/package.json")} (MISSING_DEPENDENCY)`
    ),
    result.stderr
  );
});
