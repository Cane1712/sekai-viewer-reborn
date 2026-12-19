#!/usr/bin/env node
// Checks that every page of the Reborn content site (apps/content-site) has a counterpart in
// Sekai Viewer Neo (apps/sekai-viewer-neo) at the same path: a page, or a load or endpoint that
// redirects (Neo serves the old list pages as Library tabs). Only path shapes are compared.
// Pages listed in NOT_PORTED are reported but do not fail the check.
//
//   pnpm neo:check-routes

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { toUrlShape } from "../classic/check-route-parity.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Files that make a route answer a page request (a page, or a load that redirects). */
export const REBORN_PAGE_FILES = ["+page.svelte", "+page.server.ts", "+page.ts"];
export const NEO_ROUTE_FILES = [...REBORN_PAGE_FILES, "+server.ts"];

/** Site pages of the old shell that Neo has no route for yet, with why. */
/** @type {Record<string, string>} */
export const NOT_PORTED = {};

/** Route ids of the folders below `routesDir` holding any of `fileNames`, `/` for the root. */
export const listRoutes = (routesDir, fileNames, readDir = readdirSync) => {
  const ids = new Set();
  const walk = (dir, id) => {
    for (const entry of readDir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name), `${id}/${entry.name}`);
      else if (fileNames.includes(entry.name)) ids.add(id === "" ? "/" : id);
    }
  };
  walk(routesDir, "");
  return [...ids].sort();
};

/** The URL shapes a route answers: an optional parameter (`[[region]]`) answers with and without it. */
export const urlShapes = (routeId) => {
  let shapes = [""];
  for (const segment of routeId.split("/").filter(Boolean)) {
    if (/^\(.*\)$/.test(segment)) continue;
    const optional = /^\[\[[^\]]+\]\]$/.test(segment);
    const shaped = toUrlShape(`/${optional ? "[x]" : segment}`);
    shapes = optional
      ? [...shapes, ...shapes.map((shape) => `${shape}${shaped}`)]
      : shapes.map((shape) => `${shape}${shaped}`);
  }
  return shapes.map((shape) => shape || "/");
};

/** Reborn pages without a Neo route, minus the ones known not to be ported. */
export const compareRoutes = (rebornIds, neoIds, notPorted = NOT_PORTED) => {
  const neoShapes = new Set(neoIds.flatMap(urlShapes));
  const missing = rebornIds.filter((id) => !neoShapes.has(toUrlShape(id)));
  return {
    missing: missing.filter((id) => !Object.hasOwn(notPorted, toUrlShape(id))),
    notPorted: missing.filter((id) => Object.hasOwn(notPorted, toUrlShape(id)))
  };
};

const main = () => {
  const rebornDir = path.join(repoRoot, "apps/content-site/src/routes");
  const neoDir = path.join(repoRoot, "apps/sekai-viewer-neo/src/routes");
  for (const dir of [rebornDir, neoDir]) {
    if (!existsSync(dir)) {
      console.error(`Missing route folder: ${path.relative(repoRoot, dir)}`);
      process.exit(1);
    }
  }
  const reborn = listRoutes(rebornDir, REBORN_PAGE_FILES);
  const neo = listRoutes(neoDir, NEO_ROUTE_FILES);
  const { missing, notPorted } = compareRoutes(reborn, neo);
  console.log("Comparing page paths only; what a page shows is not compared.");
  console.log(
    `content-site: ${reborn.length} page(s); ${reborn.length - missing.length - notPorted.length} with a Neo page or redirect, ${notPorted.length} not ported by decision, ${missing.length} missing.`
  );
  for (const id of notPorted) console.log(`  not ported: ${id} (${NOT_PORTED[toUrlShape(id)]})`);
  for (const id of missing) console.log(`  no Neo page or redirect for ${id}`);
  if (missing.length > 0) process.exit(1);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
