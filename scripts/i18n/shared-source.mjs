import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  findInvalidPluralMessages,
  formatInvalidPluralMessages,
  messageArgumentNames
} from "./icu-plural.mjs";
import { formatOldKey, sharedKeyMap } from "./shared-key-map.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(scriptDir, "../../packages/i18n-source");

export const appSites = ["content-site", "tools-site", "media-lab-site"];
export const sharedPrefix = "shared.";

// The apps read the shared catalogue, so an app string that repeats a shared English value
// fails `pnpm i18n:check` unless it is mapped or allowlisted.
export const EQUAL_VALUE_IS_ERROR = true;

const readJson = async (filePath) => JSON.parse(await readFile(filePath, "utf8"));

/** Reads every app's English source as `{ [site]: { [namespace]: messages } }`. */
export const loadSiteSources = async (root = sourceRoot) => {
  const sources = {};
  for (const site of appSites) {
    const fileNames = (await readdir(path.join(root, site))).filter((name) =>
      name.endsWith(".json")
    );
    sources[site] = {};
    for (const fileName of fileNames.sort()) {
      sources[site][fileName.slice(0, -".json".length)] = await readJson(
        path.join(root, site, fileName)
      );
    }
  }
  return sources;
};

export const loadSharedSource = (root = sourceRoot) =>
  readJson(path.join(root, "shared", "shared.json"));

export const loadAllowlist = () => readJson(path.join(scriptDir, "shared-allowlist.json"));

// Any quoted `shared.*` string in app code is a shared key, wherever it is held: in a
// translator call, a helper map, or a key passed to another function.
const sharedLiteralPattern = /["'`](shared\.[A-Za-z0-9_.]+)["'`]/g;
// A template literal such as `shared.theme.${mode}` is recorded as the prefix "shared.theme.*".
const sharedTemplatePattern = /`(shared\.[A-Za-z0-9_.]*)\$\{/g;

/** Adds every `shared.*` key literal and template prefix in `content` to `references`. */
export const collectSharedKeyReferences = (content, references) => {
  for (const match of content.matchAll(sharedLiteralPattern)) references.add(match[1]);
  for (const match of content.matchAll(sharedTemplatePattern)) references.add(`${match[1]}*`);
  return references;
};

/** References with no shared key: an exact key that is missing, or a prefix no key has. */
export const findMissingSharedReferences = (references, shared) => {
  const keys = Object.keys(shared);
  return [...references]
    .filter((reference) =>
      reference.endsWith("*")
        ? !keys.some((key) => key.startsWith(reference.slice(0, -1)))
        : !(reference in shared)
    )
    .sort();
};

const sourceEntries = (sources) =>
  Object.entries(sources).flatMap(([site, namespaces]) =>
    Object.entries(namespaces).flatMap(([namespace, messages]) =>
      Object.entries(messages).map(([key, value]) => ({ site, namespace, key, value }))
    )
  );

const lookup = (sources, { site, namespace, key }) => sources[site]?.[namespace]?.[key];

const findPrefixedAppKeys = (sources) =>
  sourceEntries(sources)
    .filter(({ key }) => key.startsWith(sharedPrefix))
    .map((entry) => `${formatOldKey(entry)} uses the reserved "${sharedPrefix}" prefix.`);

const findSharedMessageErrors = (shared) => {
  const errors = Object.entries(shared).flatMap(([key, value]) => {
    if (!key.startsWith(sharedPrefix))
      return [`${key} in shared.json must start with "${sharedPrefix}".`];
    if (typeof value !== "string" || messageArgumentNames(value) === null) {
      return [`${key} in shared.json is not a valid ICU message.`];
    }
    return [];
  });
  const invalidPlurals = findInvalidPluralMessages(shared);
  if (invalidPlurals.length > 0) {
    errors.push(formatInvalidPluralMessages("shared/shared.json", invalidPlurals));
  }
  return errors;
};

const findKeyMapMismatches = (shared, keyMap) => [
  ...Object.keys(shared)
    .filter((key) => !keyMap[key]?.length)
    .map((key) => `${key} is in shared.json but has no old keys in shared-key-map.mjs.`),
  ...Object.keys(keyMap)
    .filter((key) => !(key in shared))
    .map((key) => `${key} is in shared-key-map.mjs but not in shared.json.`)
];

// The key map stays as the migration record for the translations repository, whose
// `migrate-shared-keys.mjs --delete-old` relies on every mapped old key being gone from here.
const findMappedKeyErrors = (keyMap, sources) => {
  const errors = [];
  const seen = new Map();
  for (const [sharedKey, oldKeys] of Object.entries(keyMap)) {
    for (const oldKey of oldKeys) {
      const id = formatOldKey(oldKey);
      if (seen.has(id)) errors.push(`${id} is mapped to both ${seen.get(id)} and ${sharedKey}.`);
      seen.set(id, sharedKey);
      if (lookup(sources, oldKey) !== undefined) {
        errors.push(`${id} is mapped to ${sharedKey} but still in the source; use ${sharedKey}.`);
      }
    }
  }
  return errors;
};

const allowlistId = ({ site, namespace, key }) => `${site}/${namespace}:${key}`;

const findAllowlistErrors = (allowlist, sources) =>
  allowlist.flatMap((entry) => {
    if (!entry.reason?.trim()) return [`Allowlist entry ${allowlistId(entry)} has no reason.`];
    return lookup(sources, entry) === undefined
      ? [`Allowlist entry ${allowlistId(entry)} is not in the source.`]
      : [];
  });

/** App strings whose English equals a shared value but that are neither mapped nor allowlisted. */
const findUnmappedEqualValues = (shared, keyMap, allowlist, sources) => {
  const sharedKeysByValue = new Map();
  for (const [key, value] of Object.entries(shared)) {
    sharedKeysByValue.set(value, [...(sharedKeysByValue.get(value) ?? []), key]);
  }
  const mapped = new Set(Object.values(keyMap).flat().map(formatOldKey));
  const allowed = new Set(allowlist.map(allowlistId));

  return sourceEntries(sources)
    .filter(({ value }) => sharedKeysByValue.has(value))
    .filter((entry) => !mapped.has(formatOldKey(entry)) && !allowed.has(allowlistId(entry)))
    .map(
      (entry) =>
        `${formatOldKey(entry)} repeats the English of ${sharedKeysByValue.get(entry.value).join(", ")} ` +
        `("${entry.value}"). Map it in shared-key-map.mjs or list it in shared-allowlist.json.`
    );
};

/** Checks the shared catalogue against the key map, the allowlist, and the app sources. */
export const checkSharedCatalogue = ({
  shared,
  keyMap = sharedKeyMap,
  allowlist,
  sources,
  equalValueIsError = EQUAL_VALUE_IS_ERROR
}) => {
  const errors = [
    ...findPrefixedAppKeys(sources),
    ...findSharedMessageErrors(shared),
    ...findKeyMapMismatches(shared, keyMap),
    ...findMappedKeyErrors(keyMap, sources),
    ...findAllowlistErrors(allowlist, sources)
  ];
  const duplicates = findUnmappedEqualValues(shared, keyMap, allowlist, sources);
  return equalValueIsError
    ? { errors: [...errors, ...duplicates], warnings: [] }
    : { errors, warnings: duplicates };
};

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

if (isMainModule && process.argv[2] === "check") {
  const { errors, warnings } = checkSharedCatalogue({
    shared: await loadSharedSource(),
    allowlist: await loadAllowlist(),
    sources: await loadSiteSources()
  });
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  for (const error of errors) console.error(error);
  if (errors.length > 0) {
    process.exitCode = 1;
  } else {
    console.log("Shared i18n catalogue is consistent.");
  }
}
