import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  findInvalidPluralMessages,
  formatInvalidPluralMessages,
  messageArgumentNames
} from "./icu-plural.mjs";
import { formatOldKey, rewordedSharedKeys, sharedKeyMap } from "./shared-key-map.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(scriptDir, "../../packages/i18n-source");

export const appSites = ["content-site", "tools-site", "media-lab-site"];
export const sharedPrefix = "shared.";

// The apps do not read the shared catalogue yet, so an app string that repeats a shared
// English value only warns. Once the apps use the shared keys, set this to true so such a
// duplicate fails `pnpm i18n:check`.
export const EQUAL_VALUE_IS_ERROR = false;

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

const sameArguments = (left, right) => {
  const leftNames = messageArgumentNames(left);
  const rightNames = messageArgumentNames(right);
  return (
    leftNames !== null &&
    rightNames !== null &&
    JSON.stringify(leftNames) === JSON.stringify(rightNames)
  );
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

const findMappedKeyErrors = (shared, keyMap, sources, reworded) => {
  const errors = [];
  const rewordedKeys = new Set(reworded);
  const seen = new Map();
  for (const [sharedKey, oldKeys] of Object.entries(keyMap)) {
    for (const oldKey of oldKeys) {
      const id = formatOldKey(oldKey);
      const value = lookup(sources, oldKey);
      if (seen.has(id)) errors.push(`${id} is mapped to both ${seen.get(id)} and ${sharedKey}.`);
      seen.set(id, sharedKey);
      if (value === undefined) {
        errors.push(`${sharedKey} maps ${id}, which is not in the source.`);
      } else if (sharedKey in shared && !sameArguments(value, shared[sharedKey])) {
        errors.push(`${sharedKey} and ${id} use different placeholders.`);
      } else if (
        sharedKey in shared &&
        !rewordedKeys.has(sharedKey) &&
        value !== shared[sharedKey]
      ) {
        errors.push(
          `${id} has other English than ${sharedKey}; list the key as reworded or unmap it.`
        );
      }
    }
  }
  return errors;
};

// A reworded key whose old keys all match the shared English again is no longer reworded.
const findStaleRewordings = (shared, keyMap, sources, reworded) =>
  reworded
    .filter((key) => (keyMap[key] ?? []).every((oldKey) => lookup(sources, oldKey) === shared[key]))
    .map((key) => `${key} is listed as reworded but every old key has its English.`);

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
  reworded = rewordedSharedKeys,
  equalValueIsError = EQUAL_VALUE_IS_ERROR
}) => {
  const errors = [
    ...findPrefixedAppKeys(sources),
    ...findSharedMessageErrors(shared),
    ...findKeyMapMismatches(shared, keyMap),
    ...findMappedKeyErrors(shared, keyMap, sources, reworded),
    ...findStaleRewordings(shared, keyMap, sources, reworded),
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
