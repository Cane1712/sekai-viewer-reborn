// Vite helpers shared by the classic projects of the apps (apps/<app>/classic/vite.config.ts).
// The configs import this file by relative path, so Vite bundles it with the config.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";

/**
 * `CLASSIC_BASE_PATH`: the path the build is served under. Unset means `/classic`; an empty
 * string serves it from the root of its own host. A set value is one or more path segments
 * with a leading slash and no trailing one, as SvelteKit's `paths.base` requires.
 */
export const readClassicBasePath = (value: string | undefined): string => {
  if (value === undefined) return "/classic";
  const trimmed = value.trim().replace(/\/+$/, "");
  if (trimmed === "") return "";
  if (!/^(?:\/[A-Za-z0-9._~-]+)+$/.test(trimmed)) {
    throw new Error("CLASSIC_BASE_PATH must be empty or a path such as /classic.");
  }
  return trimmed;
};

/** `CLASSIC_APP_DIR`: SvelteKit's asset folder, so several builds can share one host. */
export const readClassicAppDir = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return "_app";
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    throw new Error("CLASSIC_APP_DIR must be one folder name such as _app.");
  }
  return trimmed;
};

const ROUTE_KEY_MODULE = "\0classic-route-key";

/**
 * Lets `import.meta.glob(..., { query: "?route-key", eager: true })` list files by name without
 * loading them: every such import resolves to one empty module. `#classic/reborn-routes.ts` uses it
 * to know Reborn's pages at build time while Reborn's page code stays out of the classic build.
 */
export const routeKeyPlugin = (): Plugin => ({
  name: "classic-route-key",
  enforce: "pre",
  resolveId: (id) => (id.endsWith("?route-key") ? ROUTE_KEY_MODULE : null),
  load: (id) => (id === ROUTE_KEY_MODULE ? "export default null;" : null)
});

const contentTypes: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json"
};

const listFiles = (root: string): string[] => {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(relative(root, path).split(sep).join("/"));
    }
  };
  if (existsSync(root)) walk(root);
  return files;
};

/**
 * Serves the app's Reborn `static` folder beside the classic one, so shared library code that
 * calls `asset("chr_ts/...")` finds its files without copies in the repository. A file in the
 * classic folder wins. In dev a middleware answers below the base path; in a build the files are
 * copied into the client output.
 */
export const rebornStaticPlugin = ({
  rebornStaticDir,
  classicStaticDir,
  basePath
}: {
  rebornStaticDir: string;
  classicStaticDir: string;
  basePath: string;
}): Plugin => {
  const rebornFiles = new Set(listFiles(rebornStaticDir));
  const isShadowed = (file: string): boolean => existsSync(join(classicStaticDir, file));
  return {
    name: "classic-reborn-static",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = decodeURIComponent((request.url ?? "").split("?")[0] ?? "");
        const prefix = `${basePath}/`;
        if (!pathname.startsWith(prefix)) return next();
        const file = pathname.slice(prefix.length);
        if (!rebornFiles.has(file) || isShadowed(file)) return next();
        response.setHeader(
          "content-type",
          contentTypes[extname(file).toLowerCase()] ?? "application/octet-stream"
        );
        response.end(readFileSync(resolve(rebornStaticDir, file)));
      });
    },
    writeBundle(options) {
      const outDir = (options.dir ?? "").split(sep).join("/");
      if (!outDir.endsWith("/output/client")) return;
      for (const file of rebornFiles) {
        if (isShadowed(file)) continue;
        const target = join(options.dir!, file);
        if (existsSync(target)) continue;
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(rebornStaticDir, file), target);
      }
    }
  };
};

/**
 * A `server.watch.ignored` entry for the classic project's adapter output folder. A build
 * deletes and recreates that folder, and on Windows a watch left on the deleted folder reports
 * changes without end, so a dev server left running beside a build keeps a CPU core busy.
 */
export const ignoreClassicBuildOutput = (classicRoot: string): ((file: string) => boolean) => {
  const buildDir = resolve(classicRoot, "build").split(sep).join("/");
  return (file) => {
    const candidate = file.split(sep).join("/");
    return candidate === buildDir || candidate.startsWith(`${buildDir}/`);
  };
};
