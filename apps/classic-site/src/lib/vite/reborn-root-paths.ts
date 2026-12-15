// Reborn's library builds root-relative addresses ("/story-reader/api/...") because Reborn is
// served from the root of its host. Under the classic base path those would reach the Reborn
// site, so this build step prefixes the base while compiling Reborn's `src/lib`, leaving Reborn's
// files unedited.
import { sep } from "node:path";
import type { Plugin } from "vite";

/** The first path segments of the media lab's own pages, endpoints and static files. */
export const REBORN_ROOT_PATH_PREFIXES = ["story-reader", "live2d", "chibi", "chr_ts"] as const;

// A template literal that continues with `${...}` right after the prefix is left alone: its tail
// is a whole path built elsewhere, which the classic pages do not use.
const ROOT_PATH_LITERAL = new RegExp(
  `(["'\`])/(${REBORN_ROOT_PATH_PREFIXES.join("|")})(?=["'\`/?#])`,
  "g"
);

export const rewriteRebornRootPaths = (code: string, basePath: string): string =>
  basePath === ""
    ? code
    : code.replace(
        ROOT_PATH_LITERAL,
        (_match, quote: string, prefix: string) => `${quote}${basePath}/${prefix}`
      );

const toPosix = (path: string): string => path.split(sep).join("/");

/** Tests are excluded. */
export const isRebornLibSource = (id: string, rebornLibDir: string): boolean => {
  const file = toPosix(id.split("?")[0] ?? "");
  const dir = `${toPosix(rebornLibDir).replace(/\/+$/, "")}/`;
  return file.startsWith(dir) && /\.(?:ts|js|svelte)$/.test(file) && !/\.test\.[a-z]+$/.test(file);
};

/** Runs before Svelte compiles. */
export const rebornRootPathPlugin = ({
  rebornLibDir,
  basePath
}: {
  rebornLibDir: string;
  basePath: string;
}): Plugin => ({
  name: "classic-reborn-root-paths",
  enforce: "pre",
  transform(code, id) {
    if (basePath === "" || !isRebornLibSource(id, rebornLibDir)) return null;
    const rewritten = rewriteRebornRootPaths(code, basePath);
    return rewritten === code ? null : { code: rewritten, map: null };
  }
});
