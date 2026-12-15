import assert from "node:assert/strict";
import { test } from "node:test";
import { checkApp, compareRoutes, listRouteIds, toUrlShape } from "./check-route-parity.mjs";

test("pages in nested folders are found, other files are not", () => {
  const dir = (name) => ({ name, isDirectory: () => true });
  const file = (name) => ({ name, isDirectory: () => false });
  const tree = {
    routes: [file("+page.svelte"), file("+layout.svelte"), dir("card")],
    "routes/card": [dir("[region]")],
    "routes/card/[region]": [dir("[id]"), file("+page.ts")],
    "routes/card/[region]/[id]": [file("+page.svelte")]
  };
  const readDir = (dirPath) => tree[dirPath.split(/[\\/]/).join("/")];
  assert.deepEqual(listRouteIds("routes", "+page.svelte", readDir), ["/", "/card/[region]/[id]"]);
});

test("route groups and parameter names do not change the URL shape", () => {
  assert.equal(toUrlShape("/(classic)/card/[region]/[id]"), "/card/[]/[]");
  assert.equal(toUrlShape("/card/[r]/[cardId]"), "/card/[]/[]");
  assert.equal(toUrlShape("/(classic)"), "/");
  assert.equal(toUrlShape("/"), "/");
  assert.equal(toUrlShape("/l2d/[[modelId]]"), "/l2d/[[]]");
  assert.equal(toUrlShape("/storyreader/[...path]"), "/storyreader/[...]");
  assert.equal(toUrlShape("/a/[id=integer]"), "/a/[]");
});

test("a Reborn page without a classic page is reported, classic-only pages are listed", () => {
  const result = compareRoutes(
    ["/", "/card/[region]/[id]", "/musics/[region]"],
    ["/(classic)", "/(classic)/card/[region]/[id]", "/(classic)/about", "/(classic)/[...path]"]
  );
  assert.deepEqual(result, { missing: ["/musics/[region]"], classicOnly: ["/(classic)/about"] });
});

test("an app fails the check when either of its route trees is missing", () => {
  const dir = (name) => ({ name, isDirectory: () => true });
  const file = (name) => ({ name, isDirectory: () => false });
  const tree = {
    "apps/a/src/routes": [file("+page.svelte"), dir("about")],
    "apps/a/src/routes/about": [file("+page.svelte")],
    "apps/classic-site/src/routes": [dir("(classic)")],
    "apps/classic-site/src/routes/(classic)": [file("+page.svelte")]
  };
  const key = (dirPath) => dirPath.split(/[\\/]/).join("/");
  const readDir = (dirPath) => tree[key(dirPath)];
  const existsWithout = (removed) => (dirPath) => key(dirPath) !== removed && key(dirPath) in tree;

  assert.deepEqual(checkApp("apps", "a", readDir, existsWithout(undefined)), {
    reborn: ["/", "/about"],
    classic: ["/(classic)"],
    missing: ["/about"],
    classicOnly: []
  });
  assert.deepEqual(checkApp("apps", "a", readDir, existsWithout("apps/classic-site/src/routes")), {
    error: "classic-site: the classic route folder is missing."
  });
  assert.deepEqual(checkApp("apps", "a", readDir, existsWithout("apps/a/src/routes")), {
    error: "a: the Reborn route folder is missing."
  });
});
