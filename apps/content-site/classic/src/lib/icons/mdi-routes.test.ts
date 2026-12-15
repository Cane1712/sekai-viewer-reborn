// Guards the classic icon registry: every `mdi:*` name a page can render must be registered
// before the page hydrates (Reborn's registry, the kit's classicIcons, or the page's own group
// in ./routes/<first path segment>.ts). The check follows each route's static imports from its
// +page/+layout files through the classic sources (`#classic/`) and the app's (`#lib/`).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const iconsDir = dirname(fileURLToPath(import.meta.url));
const srcDir = resolve(iconsDir, "../..");
const routesDir = join(srcDir, "routes");
const appSrcDir = resolve(srcDir, "../../src");
const packagesDir = resolve(srcDir, "../../../../packages");
const rebornIconsFile = join(appSrcDir, "lib/icons/mdi.ts");

const ICON_NAME = /["'`](mdi:[a-z0-9-]+)["'`]/g;
const IMPORT_SPEC =
  /(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
const SOURCE_FILE = /\.(svelte|ts|js)$/;

const read = (path: string): string => readFileSync(path, "utf8");
const iconNames = (text: string): string[] => [...text.matchAll(ICON_NAME)].map((m) => m[1]!);

const groupFile = (segment: string): string =>
  join(iconsDir, "routes", `${segment === "" ? "home" : segment}.ts`);

const shellNames = new Set(iconNames(read(rebornIconsFile)));
const classicNames = new Set(iconNames(read(join(packagesDir, "ui-classic/src/icons.ts"))));
const groupNames = (segment: string): Set<string> =>
  existsSync(groupFile(segment)) ? new Set(iconNames(read(groupFile(segment)))) : new Set();
const everyRegisteredName = new Set([
  ...shellNames,
  ...classicNames,
  ...readdirSync(join(iconsDir, "routes")).flatMap((file) =>
    iconNames(read(join(iconsDir, "routes", file)))
  )
]);

const walk = (dir: string, onFile: (path: string) => void): void => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (!["node_modules", ".svelte-check", ".svelte-kit", "dist", "build"].includes(entry)) {
        walk(path, onFile);
      }
    } else if (SOURCE_FILE.test(entry) && !entry.includes(".test.")) {
      onFile(path);
    }
  }
};

const packageIconCache = new Map<string, string[]>();
const packageIcons = (name: string): string[] => {
  let names = packageIconCache.get(name);
  if (!names) {
    const found: string[] = [];
    const dir = join(packagesDir, name, "src");
    if (existsSync(dir)) walk(dir, (path) => found.push(...iconNames(read(path))));
    names = found;
    packageIconCache.set(name, names);
  }
  return names;
};

const resolveImport = (spec: string, from: string): string | null => {
  let base: string;
  if (spec.startsWith("#classic/")) base = join(srcDir, "lib", spec.slice(5));
  else if (spec.startsWith("#lib/")) base = join(appSrcDir, "lib", spec.slice(5));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  const candidates = [
    ...(base.endsWith(".js") ? [`${base.slice(0, -3)}.ts`] : []),
    base,
    `${base}.ts`,
    `${base}.js`,
    `${base}.svelte`,
    join(base, "index.ts")
  ];
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  return found ? normalize(found) : null;
};

/** Icon names reachable from the given files: app sources and the packages they import. */
const reachableIcons = (starts: string[]): { own: Set<string>; packages: Set<string> } => {
  const seen = new Set<string>();
  const own = new Set<string>();
  const packages = new Set<string>();
  const stack = starts.filter((path) => existsSync(path));
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = read(file);
    for (const name of iconNames(text)) own.add(name);
    for (const match of text.matchAll(IMPORT_SPEC)) {
      const spec = match[1] ?? match[2] ?? match[3] ?? "";
      if (spec.startsWith("@platform/")) {
        for (const name of packageIcons(spec.split("/")[1]!)) packages.add(name);
        continue;
      }
      const target = resolveImport(spec, file);
      // The registries name every icon; following them would hide a missing one.
      if (target && !target.startsWith(iconsDir) && target !== normalize(rebornIconsFile)) {
        stack.push(target);
      }
    }
  }
  return { own, packages };
};

const LAYOUT_FILES = ["+layout.svelte", "+layout.ts", "+layout.server.ts"];
const PAGE_FILES = ["+page.svelte", "+page.ts", "+page.server.ts"];

type RoutePage = { id: string; segment: string; files: string[] };

const routePages = (): RoutePage[] => {
  const pages: RoutePage[] = [];
  const visit = (dir: string, layouts: string[]): void => {
    const here = [...layouts, ...LAYOUT_FILES.map((file) => join(dir, file))];
    if (existsSync(join(dir, "+page.svelte"))) {
      const parts = relative(routesDir, dir)
        .split(/[\\/]/)
        .filter((part) => part !== "" && !(part.startsWith("(") && part.endsWith(")")));
      pages.push({
        id: `/${parts.join("/")}`,
        segment: parts[0] ?? "",
        files: [...here, ...PAGE_FILES.map((file) => join(dir, file))]
      });
    }
    for (const entry of readdirSync(dir)) {
      if (statSync(join(dir, entry)).isDirectory()) visit(join(dir, entry), here);
    }
  };
  visit(routesDir, []);
  return pages;
};

describe("split mdi icon registry", () => {
  it("registers what the layout and the error page render in the shell set", () => {
    const groupDir = join(routesDir, "(classic)");
    const { own } = reachableIcons([
      ...LAYOUT_FILES.map((file) => join(groupDir, file)),
      join(groupDir, "+error.svelte")
    ]);
    const missing = [...own].filter((name) => !shellNames.has(name) && !classicNames.has(name));
    expect(missing, "add these to classicIcons in packages/ui-classic/src/icons.ts").toEqual([]);
  });

  it.each(routePages().map((page) => [page.id, page] as const))(
    "registers every icon %s renders before it hydrates",
    (_id, page) => {
      const { own } = reachableIcons(page.files);
      const group = groupNames(page.segment);
      const missing = [...own].filter(
        (name) => !shellNames.has(name) && !classicNames.has(name) && !group.has(name)
      );
      expect(missing, `add these to ${relative(srcDir, groupFile(page.segment))}`).toEqual([]);
      const usesGroup = [...own].some(
        (name) => !shellNames.has(name) && !classicNames.has(name) && group.has(name)
      );
      if (usesGroup) {
        const groupImport = `#classic/icons/routes/${page.segment === "" ? "home" : page.segment}`;
        const imported = page.files.some(
          (file) => existsSync(file) && read(file).includes(groupImport)
        );
        expect(imported, `import "${groupImport}" in the page of ${page.id}`).toBe(true);
      }
    }
  );

  it("registers every icon the shared packages can render", () => {
    const { packages } = reachableIcons(routePages().flatMap((page) => page.files));
    const missing = [...packages].filter((name) => !everyRegisteredName.has(name));
    expect(missing, "add these to classic/src/lib/icons/routes/rare.ts").toEqual([]);
  });
});
