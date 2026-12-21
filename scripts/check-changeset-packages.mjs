// Fails when a changeset names a package that is not in the workspace: `changeset version`
// would stop the release on main ("… which is not in the workspace").
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const names = new Set();
for (const dir of ["apps", "packages"]) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const manifest = join(root, dir, entry.name, "package.json");
    if (entry.isDirectory() && existsSync(manifest)) {
      names.add(JSON.parse(readFileSync(manifest, "utf8")).name);
    }
  }
}

const problems = [];
const changesetDir = join(root, ".changeset");
for (const file of readdirSync(changesetDir).filter((name) => name.endsWith(".md"))) {
  if (file === "README.md") continue;
  const text = readFileSync(join(changesetDir, file), "utf8");
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  for (const line of front.split(/\r?\n/)) {
    const match = /^\s*["']?([^"':]+)["']?\s*:\s*(major|minor|patch|none)\s*$/.exec(line);
    if (match && !names.has(match[1]))
      problems.push(`${file}: "${match[1]}" is not a workspace package`);
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Every changeset names a workspace package.");
