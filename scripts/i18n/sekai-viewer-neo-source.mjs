// Checks that every UI text key Sekai Viewer Neo (apps/sekai-viewer-neo) uses exists in its
// English source (packages/i18n-source/sekai-viewer-neo/*.json, each key in one file) or the
// shared catalogue.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const appRoot = path.join(repoRoot, "apps/sekai-viewer-neo");
const sourceDir = path.join(repoRoot, "packages/i18n-source/sekai-viewer-neo");
const sharedSourcePath = path.join(repoRoot, "packages/i18n-source/shared/shared.json");

// `t("key")`, `f("key", …)`, `text().t("key")`, and keys held in data: `labelKey: "key"`,
// `titleKey: "key"` or a `titleKey="key"` prop.
const keyPatterns = [
  /\b[tf]\(\s*["']([a-zA-Z][\w.-]*)["']/g,
  /\b(?:labelKey|titleKey)\s*[:=]\s*["']([a-zA-Z][\w.-]*)["']/g
];

// Keys built from a template, with every value the template can take.
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const fxSwitches = ["hits", "notes", "spread", "reveal", "wordmark", "scroll", "layers", "press"];
const motionLevels = ["off", "subtle", "standard", "custom"];
const templateKeys = [
  {
    pattern: /`shared\.theme\.\$\{/,
    keys: ["shared.theme.auto", "shared.theme.light", "shared.theme.dark"]
  },
  {
    pattern: /`admin\.ticket\.state\.\$\{/,
    keys: ["unused", "used", "ended", "revoked"].map((state) => `admin.ticket.state.${state}`)
  },
  {
    pattern: /`settings\.accent\.\$\{/,
    keys: [
      "settings.accent.auto",
      "settings.accent.rose",
      "settings.accent.coral",
      "settings.accent.amber"
    ]
  },
  {
    pattern: /`settings\.motion\.\$\{/,
    keys: motionLevels.map((level) => `settings.motion.${level}`)
  },
  {
    pattern: /`settings\.fx\.intro\.\$\{/,
    keys: ["off", "session", "load"].map((mode) => `settings.fx.intro.${mode}`)
  },
  {
    pattern: /`settings\.fx\.page\.\$\{/,
    keys: ["wipe", "slide", "fade", "none"].map((mode) => `settings.fx.page.${mode}`)
  },
  {
    pattern: /`settings\.fx\.\$\{name\}/,
    keys: fxSwitches.map((name) => `settings.fx.${name}`)
  },
  {
    pattern: /`model\.costume\.word\.\$\{/,
    keys: [
      "unit",
      "normal",
      "casual",
      "school",
      "april",
      "culture",
      "cloth",
      "sports",
      "swim",
      "lesson",
      "wedding",
      "parttime",
      "yukata",
      "pajamas",
      "black",
      "fancostume",
      "live",
      "clb"
    ].map((word) => `model.costume.word.${word}`)
  },
  {
    pattern: /`model\.param\.group\.\$\{/,
    keys: ["head", "eyes", "brows", "mouth", "face", "body", "arms", "sway", "other"].map(
      (set) => `model.param.group.${set}`
    )
  },
  {
    pattern: /`unit\.\$\{/,
    keys: ["piapro", "leoneed", "mmj", "vbs", "wxs", "n25"].map((unit) => `unit.${unit}`)
  },
  {
    pattern: /`character\.\$\{/,
    keys: range(1, 26).map((id) => `character.${id}`)
  }
];

export const collectKeys = (content, keys) => {
  for (const pattern of keyPatterns) {
    for (const match of content.matchAll(pattern)) keys.add(match[1]);
  }
  for (const { pattern, keys: templateValues } of templateKeys) {
    if (pattern.test(content)) for (const key of templateValues) keys.add(key);
  }
};

const listSourceFiles = async (directory) => {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listSourceFiles(filePath)));
    else if (/\.(svelte|ts)$/.test(entry.name) && !entry.name.endsWith(".test.ts"))
      files.push(filePath);
  }
  return files;
};

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

if (isMainModule) {
  const available = JSON.parse(await readFile(sharedSourcePath, "utf8"));
  const seen = new Map();
  const duplicates = [];
  for (const file of (await readdir(sourceDir)).filter((name) => name.endsWith(".json")).sort()) {
    for (const [key, value] of Object.entries(
      JSON.parse(await readFile(path.join(sourceDir, file), "utf8"))
    )) {
      if (seen.has(key)) duplicates.push(`${key} (${seen.get(key)}, ${file})`);
      seen.set(key, file);
      available[key] = value;
    }
  }
  if (duplicates.length > 0) {
    console.error(
      `Duplicate sekai-viewer-neo i18n keys:\n${duplicates.map((key) => `  - ${key}`).join("\n")}`
    );
    process.exitCode = 1;
  }
  const used = new Set();
  for (const filePath of await listSourceFiles(path.join(appRoot, "src"))) {
    collectKeys(await readFile(filePath, "utf8"), used);
  }
  const missing = [...used].filter((key) => !(key in available)).sort();
  if (missing.length > 0) {
    console.error(
      `Missing sekai-viewer-neo i18n keys:\n${missing.map((key) => `  - ${key}`).join("\n")}`
    );
    process.exitCode = 1;
  } else {
    console.log("sekai-viewer-neo i18n source keys are complete.");
  }
}
