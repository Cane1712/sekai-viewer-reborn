#!/usr/bin/env node
// Checks that every Reborn page has a classic page at the same path, so the
// "Classic | Reborn" switch always lands on a real page. Only the shapes of page paths are
// compared: endpoints, loads and what a page does are not. Classic-only pages are listed for
// information. See docs/classic-skin/README.md.
//
//   node scripts/classic/check-route-parity.mjs            every app with a classic skin
//   node scripts/classic/check-route-parity.mjs tools-site one app

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** The apps that have a classic skin. Each must keep both route trees. */
export const CLASSIC_APPS = ["content-site", "tools-site", "media-lab-site"];

/** Route ids of the files named `fileName` below `routesDir`, relative to it, `/` for the root. */
export const listRouteIds = (routesDir, fileName, readDir = readdirSync) => {
  const ids = [];
  const walk = (dir, id) => {
    for (const entry of readDir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name), `${id}/${entry.name}`);
      else if (entry.name === fileName) ids.push(id === "" ? "/" : id);
    }
  };
  walk(routesDir, "");
  return ids.sort();
};

/**
 * The URL shape of a route id: route groups such as `(classic)` are dropped and parameter
 * names do not matter, so `/(classic)/card/[region]/[id]` and `/card/[r]/[cardId]` are equal.
 */
export const toUrlShape = (routeId) => {
  const segments = routeId
    .split("/")
    .filter((segment) => segment !== "" && !/^\(.*\)$/.test(segment))
    .map((segment) =>
      segment
        .replace(/\[\[[^\]]+\]\]/g, "[[]]")
        .replace(/\[\.\.\.[^\]]+\]/g, "[...]")
        .replace(/\[(?!\[|\.\.\.|\])[^\]]+\]/g, "[]")
    );
  return `/${segments.join("/")}`;
};

/** Reborn pages without a classic page, and classic pages without a Reborn page. */
export const compareRoutes = (rebornIds, classicIds) => {
  const rebornShapes = new Map(rebornIds.map((id) => [toUrlShape(id), id]));
  const classicShapes = new Map(classicIds.map((id) => [toUrlShape(id), id]));
  // A catch-all exists to draw the classic 404 page; it is not a page of its own.
  classicShapes.delete("/[...]");
  return {
    missing: [...rebornShapes].filter(([shape]) => !classicShapes.has(shape)).map(([, id]) => id),
    classicOnly: [...classicShapes]
      .filter(([shape]) => !rebornShapes.has(shape))
      .map(([, id]) => id)
  };
};

/**
 * Compares the pages of one app's two route trees. Returns `{ error }` when a route tree is
 * missing, since an app without one would otherwise drop out of the check unnoticed.
 */
export const checkApp = (appsDir, app, readDir = readdirSync, exists = existsSync) => {
  const rebornDir = path.join(appsDir, app, "src", "routes");
  const classicDir = path.join(appsDir, app, "classic", "src", "routes");
  if (!exists(rebornDir)) return { error: `${app}: the Reborn route folder is missing.` };
  if (!exists(classicDir)) return { error: `${app}: the classic route folder is missing.` };
  const reborn = listRouteIds(rebornDir, "+page.svelte", readDir);
  const classic = listRouteIds(classicDir, "+page.svelte", readDir);
  return { reborn, classic, ...compareRoutes(reborn, classic) };
};

const main = () => {
  const only = process.argv[2];
  if (only !== undefined && !CLASSIC_APPS.includes(only)) {
    console.error(`Expected an app from: ${CLASSIC_APPS.join(", ")}`);
    process.exit(1);
  }
  const appsDir = path.join(repoRoot, "apps");
  console.log("Comparing page paths only; endpoints, loads and page behaviour are not compared.");
  let failed = false;
  for (const app of only === undefined ? CLASSIC_APPS : [only]) {
    const result = checkApp(appsDir, app);
    if (result.error) {
      console.error(result.error);
      failed = true;
      continue;
    }
    const { reborn, classic, missing, classicOnly } = result;
    if (missing.length > 0) failed = true;
    console.log(
      `${app}: ${reborn.length} Reborn page(s), ${classic.length} classic page(s), ` +
        `${missing.length} without a classic page, ${classicOnly.length} classic-only.`
    );
    for (const id of missing) console.log(`  no classic page for ${id}`);
    for (const id of classicOnly) console.log(`  classic-only: ${id}`);
  }
  if (failed) process.exit(1);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
