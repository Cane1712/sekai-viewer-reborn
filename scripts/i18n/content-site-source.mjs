import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findInvalidPluralMessages, formatInvalidPluralMessages } from "./icu-plural.mjs";
import { collectSharedKeyReferences, findMissingSharedReferences } from "./shared-source.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const contentSiteRoot = path.join(repoRoot, "apps/content-site");
const sourceDir = path.join(repoRoot, "packages/i18n-source/content-site");
const sharedSourcePath = path.join(repoRoot, "packages/i18n-source/shared/shared.json");
const sharedPrefix = "shared.";
const scannedFiles = ["src/lib", "src/routes"];
// Every source dictionary is a namespace, so a new file is checked and synced without a list edit.
export const listContentSiteNamespaces = async () =>
  (await readdir(sourceDir))
    .filter((fileName) => fileName.endsWith(".json"))
    .map((fileName) => fileName.slice(0, -".json".length))
    .sort();
// Namespaces that getRouteI18nNamespaces in apps/content-site/src/routes/+layout.server.ts loads
// alongside a route's own namespace.
const companionNamespaces = {
  card: ["event"],
  character: ["card"],
  "virtual-live": ["music"]
};

const commonKeyPatterns = [
  /(?:tCommon|getInitialI18nText|getInitialLabel|translate)\(\s*(?:[^,\n]+,\s*)?["']([^"'`]+)["']/g,
  /\bt\(\s*["']([^"'`]+)["']/g,
  /\btf\(\s*["']([^"'`]+)["']/g,
  /createI18nTranslator\([^)]*\)\(\s*(?:[^,]+,\s*)?["']([^"'`]+)["']/g,
  /createI18nFormatter\([^)]*\)\(\s*["']([^"'`]+)["']/g
];
const serverKeyPatterns = [/getServerI18nText\(\s*[^,]+,\s*["']([^"'`]+)["']/g];
const sharedCommonKeys = new Set([
  "audioDownloadCloseLabel",
  "breadcrumbLabel",
  "cardAltFallback",
  "cardRarity.rarity_1",
  "cardRarity.rarity_2",
  "cardRarity.rarity_3",
  "cardRarity.rarity_4",
  "cardRarity.rarity_birthday",
  "detailLoading",
  "detailSectionLoadFailed",
  "audioDownloadLabel",
  "audioDownloadStages.fetchingAudio",
  "audioDownloadStages.fetchingCover",
  "audioDownloadStages.finalizing",
  "audioDownloadStages.preparing",
  "audioDownloadStages.ready",
  "audioDownloadStages.writingMetadata",
  "audioPauseLabel",
  "audioPlayLabel",
  "audioSeekLabel",
  "audioVolumeLabel",
  "assetTab.background",
  "assetTab.banner",
  "bannerAltSuffix",
  "cool",
  "cute",
  "debugJsonButton",
  "eventEnded",
  "eventListCurrentEvent",
  "endAt",
  "happy",
  "idLabel",
  "imageUnavailable",
  "internalResourceCodeLabel",
  "levelLabel",
  "listFilterApply",
  "listFilterReset",
  "listFiltersTitle",
  "listLoadMoreHintDesktop",
  "listLoadMoreHintMobile",
  "listOpenFilters",
  "listSortById",
  "listSortByReleaseAt",
  "listViewAgenda",
  "listViewGrid",
  "mysterious",
  "nameLabel",
  "noCurrentEventData",
  "pure",
  "spoilerContent",
  "startAt",
  "typeLabel"
]);

const namespaceByRoutePattern = [
  { pattern: /src\/routes\/\+layout\.svelte$/, namespace: "common" },
  { pattern: /src\/routes\/\+layout\.server\.ts$/, namespace: "common" },
  { pattern: /src\/routes\/\+error\.svelte$/, namespace: "error" },
  { pattern: /src\/routes\/\+page\.svelte$/, namespace: "home" },
  { pattern: /src\/routes\/support\//, namespace: "home" },
  { pattern: /src\/routes\/news\//, namespace: "home" },
  { pattern: /src\/routes\/card\//, namespace: "card" },
  { pattern: /src\/routes\/cards\//, namespace: "card" },
  { pattern: /src\/routes\/music\//, namespace: "music" },
  { pattern: /src\/routes\/musics\//, namespace: "music" },
  { pattern: /src\/routes\/gacha\//, namespace: "gacha" },
  { pattern: /src\/routes\/gachas\//, namespace: "gacha" },
  { pattern: /src\/routes\/event\//, namespace: "event" },
  { pattern: /src\/routes\/events\//, namespace: "event" },
  { pattern: /src\/routes\/virtual-live\//, namespace: "virtual-live" },
  { pattern: /src\/routes\/virtual-lives\//, namespace: "virtual-live" },
  { pattern: /src\/routes\/character\//, namespace: "character" },
  { pattern: /src\/routes\/characters\//, namespace: "character" },
  { pattern: /src\/routes\/unit\//, namespace: "unit" },
  { pattern: /src\/routes\/honors\//, namespace: "honor" },
  { pattern: /src\/routes\/missions\//, namespace: "mission" },
  { pattern: /src\/routes\/mysekai\//, namespace: "mysekai" },
  { pattern: /src\/routes\/stamps\//, namespace: "stamp" },
  { pattern: /src\/routes\/comics\//, namespace: "comic" },
  { pattern: /src\/routes\/costumes?\//, namespace: "costume" },
  { pattern: /src\/lib\/event\.ts$/, namespace: "event" },
  { pattern: /src\/lib\/components\/CurrentEventCard\.svelte$/, namespace: "home" },
  { pattern: /src\/lib\/components\/Card/, namespace: "card" },
  { pattern: /src\/lib\/components\/card\//, namespace: "card" },
  { pattern: /src\/lib\/components\/gacha\//, namespace: "gacha" },
  { pattern: /src\/lib\/components\/Music/, namespace: "music" },
  { pattern: /src\/lib\/components\/music\//, namespace: "music" },
  { pattern: /src\/lib\/components\/Event/, namespace: "event" },
  { pattern: /src\/lib\/components\/event\//, namespace: "event" },
  { pattern: /src\/lib\/components\/virtual-live\//, namespace: "virtual-live" },
  { pattern: /src\/lib\/components\/character\//, namespace: "character" },
  { pattern: /src\/lib\/components\/honor\//, namespace: "honor" },
  { pattern: /src\/lib\/components\/mission\//, namespace: "mission" },
  { pattern: /src\/lib\/components\/mysekai\//, namespace: "mysekai" },
  { pattern: /src\/lib\/components\/stamp\//, namespace: "stamp" },
  { pattern: /src\/lib\/components\/comic\//, namespace: "comic" },
  { pattern: /src\/lib\/components\/costume\//, namespace: "costume" }
];

export const namespaceForFile = (relativeFilePath) =>
  namespaceByRoutePattern.find((entry) => entry.pattern.test(relativeFilePath))?.namespace ??
  "common";

const readJson = async (filePath) => JSON.parse(await readFile(filePath, "utf8"));

const listSourceFiles = async () => {
  const files = [];

  const visit = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await visit(fullPath);
      } else if (/\.(svelte|ts)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
  };

  for (const relativeDir of scannedFiles) {
    await visit(path.join(contentSiteRoot, relativeDir));
  }

  return files;
};

export const collectKeys = async (contentSiteNamespaces) => {
  const usedKeys = Object.fromEntries(
    contentSiteNamespaces.map((namespace) => [namespace, new Set()])
  );
  // `+layout.svelte` reads the theme mode labels as `shared.theme.${mode}`.
  usedKeys.shared = new Set(["shared.theme.auto", "shared.theme.dark", "shared.theme.light"]);
  const server = new Set();
  const namespaceForKey = (key, fileNamespace) => {
    if (key.startsWith(sharedPrefix)) return "shared";
    return sharedCommonKeys.has(key) ? "common" : fileNamespace;
  };

  for (const filePath of await listSourceFiles()) {
    const content = await readFile(filePath, "utf8");
    const relativeFilePath = path.relative(contentSiteRoot, filePath).replaceAll(path.sep, "/");
    const namespace = namespaceForFile(relativeFilePath);
    collectSharedKeyReferences(content, usedKeys.shared);

    for (const pattern of commonKeyPatterns) {
      for (const match of content.matchAll(pattern)) {
        usedKeys[namespaceForKey(match[1], namespace)].add(match[1]);
      }
    }

    for (const pattern of serverKeyPatterns) {
      for (const match of content.matchAll(pattern)) {
        (match[1].startsWith(sharedPrefix) ? usedKeys.shared : server).add(match[1]);
      }
    }
  }

  usedKeys.server = server;
  return usedKeys;
};

const findMissingKeys = (usedKeys, sourceMessages) =>
  [...usedKeys].filter((key) => !(key in sourceMessages)).sort();

const check = async (contentSiteNamespaces) => {
  const [sourceMessagesByNamespace, sharedMessages, usedKeys] = await Promise.all([
    Promise.all(
      contentSiteNamespaces.map(async (namespace) => [
        namespace,
        await readJson(path.join(sourceDir, `${namespace}.json`))
      ])
    ).then(Object.fromEntries),
    readJson(sharedSourcePath),
    collectKeys(contentSiteNamespaces)
  ]);

  const missingKeysByNamespace = Object.fromEntries(
    contentSiteNamespaces
      .map((namespace) => {
        const sourceMessages =
          namespace === "common" || namespace === "server"
            ? sourceMessagesByNamespace[namespace]
            : Object.assign(
                {},
                sourceMessagesByNamespace.common,
                ...(companionNamespaces[namespace] ?? []).map(
                  (companion) => sourceMessagesByNamespace[companion]
                ),
                sourceMessagesByNamespace[namespace]
              );

        return [namespace, findMissingKeys(usedKeys[namespace] ?? new Set(), sourceMessages)];
      })
      .filter(([, keys]) => keys.length > 0)
  );
  // `shared.*` keys resolve from the shared catalogue on every route.
  const missingSharedKeys = findMissingSharedReferences(usedKeys.shared, sharedMessages);
  if (missingSharedKeys.length > 0) missingKeysByNamespace.shared = missingSharedKeys;

  const invalidPluralsByNamespace = contentSiteNamespaces
    .map((namespace) => [
      namespace,
      findInvalidPluralMessages(sourceMessagesByNamespace[namespace])
    ])
    .filter(([, invalid]) => invalid.length > 0);
  for (const [namespace, invalid] of invalidPluralsByNamespace) {
    console.error(formatInvalidPluralMessages(`content-site/${namespace}.json`, invalid));
  }

  if (Object.keys(missingKeysByNamespace).length > 0) {
    for (const [namespace, missingKeys] of Object.entries(missingKeysByNamespace)) {
      console.error(
        `Missing ${namespace} i18n keys:\n${missingKeys.map((key) => `  - ${key}`).join("\n")}`
      );
    }
    process.exitCode = 1;
    return;
  }
  if (invalidPluralsByNamespace.length > 0) {
    process.exitCode = 1;
    return;
  }

  console.log("content-site i18n source keys are complete.");
};

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

if (isMainModule) {
  const command = process.argv[2] ?? "check";

  // Syncing to the translation repository lives in scripts/i18n/sync.mjs, which covers every site.
  if (command !== "check") {
    throw new Error(`Unknown command: ${command}`);
  }
  await check(await listContentSiteNamespaces());
}
