import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { messageArgumentNames } from "./icu-plural.mjs";
import { formatOldKey, sharedKeyMap } from "./shared-key-map.mjs";
import { siteSyncTargets } from "./sync.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(scriptDir, "../../packages/i18n-source");
const subdirectoryBySite = Object.fromEntries(
  siteSyncTargets.map(({ site, targetSubdirectory }) => [site, targetSubdirectory])
);

const dictionaryPath = (root, locale, site, namespace) =>
  path.join(root, locale, subdirectoryBySite[site], `${namespace}.json`);
const sharedPath = (root, locale) => dictionaryPath(root, locale, "shared", "shared");

const sortRecord = (record) =>
  Object.fromEntries(Object.entries(record).sort(([left], [right]) => left.localeCompare(right)));
const serialize = (messages) => `${JSON.stringify(messages, null, 2)}\n`;

const readJsonIfExists = async (filePath) => {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw new Error(`Cannot read ${filePath}: ${error.message}`, { cause: error });
  }
};

/** Reads each dictionary file once; parse errors surface before anything is written. */
const createReader = () => {
  const cache = new Map();
  return (filePath) => {
    if (!cache.has(filePath)) cache.set(filePath, readJsonIfExists(filePath));
    return cache.get(filePath);
  };
};

const fileExists = (filePath) =>
  access(filePath).then(
    () => true,
    () => false
  );

// A locale directory holds the content-site `common.json`; `scripts/` and `tests/` do not.
const listLocales = async (target) => {
  const directories = (await readdir(target, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name);
  const isLocale = await Promise.all(
    directories.map((name) => fileExists(path.join(target, name, "common.json")))
  );
  return directories.filter((_name, index) => isLocale[index]).sort();
};

const sameArguments = (left, right) => {
  const leftNames = messageArgumentNames(left);
  const rightNames = messageArgumentNames(right);
  return (
    leftNames !== null &&
    rightNames !== null &&
    JSON.stringify(leftNames) === JSON.stringify(rightNames)
  );
};

const isText = (value) => typeof value === "string" && value.trim() !== "";

/**
 * Picks one locale's value for one shared key. `candidates` are the old keys in map order,
 * each `{ id, value, english }`. A translated candidate (one that differs from its own
 * English) wins in order, unless `override` names the winner; an existing non-English
 * shared value is kept; otherwise the shared English is used. Candidates with other
 * placeholders than the shared English are never used.
 */
export const pickSharedValue = ({ sharedEnglish, candidates, existing, override }) => {
  const usable = candidates.filter(
    ({ value }) => isText(value) && sameArguments(value, sharedEnglish)
  );
  const rejected = candidates.filter(
    ({ value }) => isText(value) && !sameArguments(value, sharedEnglish)
  );
  const translated = usable.filter(({ value, english }) => value !== english);
  const conflict = new Set(translated.map(({ value }) => value)).size > 1;
  const base = { rejected, conflict, candidates: translated };

  if (override !== undefined) {
    const winner = usable.find(({ id }) => id === override);
    if (!winner) throw new Error(`Override ${override} is not a usable candidate.`);
    return { ...base, value: winner.value, source: "override", winner: winner.id };
  }
  if (isText(existing) && existing !== sharedEnglish && sameArguments(existing, sharedEnglish)) {
    return { ...base, conflict: false, value: existing, source: "existing", winner: null };
  }
  const [winner] = translated;
  return winner
    ? { ...base, value: winner.value, source: "candidate", winner: winner.id }
    : { ...base, value: sharedEnglish, source: "english", winner: null };
};

const loadSharedEnglish = async (target, read, dryRun) => {
  const fromTarget = await read(sharedPath(target, "en"));
  if (fromTarget) return { sharedEnglish: fromTarget, sharedEnglishFrom: "target" };
  if (!dryRun) {
    throw new Error(
      `${sharedPath(target, "en")} is missing. Merge the source sync PR that adds it first.`
    );
  }
  const fromSource = await read(path.join(sourceRoot, "shared", "shared.json"));
  return { sharedEnglish: fromSource, sharedEnglishFrom: "viewer source" };
};

const oldValue = async (read, root, locale, oldKey) =>
  (await read(dictionaryPath(root, locale, oldKey.site, oldKey.namespace)))?.[oldKey.key];

const viewerSourceValue = async (read, root, { site, namespace, key }) =>
  (await read(path.join(root, site, `${namespace}.json`)))?.[key];

const readCandidates = async (read, target, locale, oldKeys, root = sourceRoot) =>
  Promise.all(
    oldKeys.map(async (oldKey) => ({
      id: formatOldKey(oldKey),
      value: await oldValue(read, target, locale, oldKey),
      english:
        (await oldValue(read, target, "en", oldKey)) ??
        (await viewerSourceValue(read, root, oldKey))
    }))
  );

const checkOverrides = (overrides, locales) => {
  for (const [locale, keys] of Object.entries(overrides)) {
    if (!locales.includes(locale)) throw new Error(`Override locale ${locale} does not exist.`);
    for (const key of Object.keys(keys)) {
      if (!(key in sharedKeyMap)) throw new Error(`Override key ${key} is not a shared key.`);
    }
  }
};

const migrateLocale = async ({ target, locale, read, sharedEnglish, overrides }) => {
  const existing = (await read(sharedPath(target, locale))) ?? {};
  const messages = {};
  const results = [];
  const warnings = Object.keys(existing)
    .filter((key) => !(key in sharedEnglish))
    .map((key) => `${locale}/shared/shared.json has ${key}, which en lacks; it is dropped.`);
  for (const [key, english] of Object.entries(sharedEnglish)) {
    const candidates = await readCandidates(read, target, locale, sharedKeyMap[key] ?? []);
    const override = overrides[locale]?.[key];
    let result;
    try {
      result = pickSharedValue({
        sharedEnglish: english,
        candidates,
        existing: existing[key],
        override
      });
    } catch (error) {
      throw new Error(`${locale} ${key}: ${error.message}`, { cause: error });
    }
    messages[key] = result.value;
    results.push({ locale, key, ...result });
  }
  return {
    filePath: sharedPath(target, locale),
    messages: sortRecord(messages),
    results,
    warnings
  };
};

/**
 * Copies the old per-site translations into `<locale>/shared/shared.json` for every locale
 * except `en`, keeping the old keys. Everything is read and checked before the first write.
 */
export const migrateSharedKeys = async (target, { dryRun = false, overrides = {} } = {}) => {
  const read = createReader();
  const locales = (await listLocales(target)).filter((locale) => locale !== "en");
  checkOverrides(overrides, locales);
  const { sharedEnglish, sharedEnglishFrom } = await loadSharedEnglish(target, read, dryRun);

  const files = [];
  for (const locale of locales) {
    files.push(await migrateLocale({ target, locale, read, sharedEnglish, overrides }));
  }
  if (!dryRun) {
    for (const { filePath, messages } of files) {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, serialize(messages));
    }
  }
  return {
    sharedEnglishFrom,
    locales,
    results: files.flatMap(({ results }) => results),
    warnings: files.flatMap(({ warnings }) => warnings)
  };
};

const oldKeys = () => Object.values(sharedKeyMap).flat();

const refuse = (reason, items) => {
  const shown = items.slice(0, 20).map((item) => `  - ${item}`);
  const more = items.length > 20 ? [`  … and ${items.length - 20} more`] : [];
  throw new Error([`Refusing to delete old keys: ${reason}`, ...shown, ...more].join("\n"));
};

const findKeysStillInSource = async (read, root) => {
  const present = await Promise.all(
    oldKeys().map(async (oldKey) =>
      (await viewerSourceValue(read, root, oldKey)) === undefined ? null : formatOldKey(oldKey)
    )
  );
  return present.filter((id) => id !== null);
};

const findIncompleteLocales = async (read, target, locales, sharedEnglish) => {
  const incomplete = [];
  for (const locale of locales) {
    const shared = await read(sharedPath(target, locale));
    if (!shared || Object.keys(sharedEnglish).some((key) => !(key in shared))) {
      incomplete.push(locale);
    }
  }
  return incomplete;
};

// A translated old value would be lost when its shared value is still the English.
const findLostTranslations = async (read, target, locales, sharedEnglish, root) => {
  const lost = [];
  for (const locale of locales.filter((name) => name !== "en")) {
    const shared = await read(sharedPath(target, locale));
    for (const [key, english] of Object.entries(sharedEnglish)) {
      if (shared[key] !== english) continue;
      const candidates = await readCandidates(read, target, locale, sharedKeyMap[key] ?? [], root);
      for (const { id, value } of candidates.filter(
        (candidate) => isText(candidate.value) && candidate.value !== candidate.english
      )) {
        lost.push(`${locale} ${key}: ${id} ${JSON.stringify(value)}`);
      }
    }
  }
  return lost;
};

const planDeletions = async (read, target, locales) => {
  const writes = [];
  let removed = 0;
  for (const locale of locales) {
    const keysByFile = Map.groupBy(oldKeys(), ({ site, namespace }) =>
      dictionaryPath(target, locale, site, namespace)
    );
    for (const [filePath, fileKeys] of keysByFile) {
      const messages = await read(filePath);
      const doomed = new Set(
        fileKeys.map(({ key }) => key).filter((key) => key in (messages ?? {}))
      );
      if (doomed.size === 0) continue;
      removed += doomed.size;
      writes.push({
        filePath,
        messages: Object.fromEntries(Object.entries(messages).filter(([key]) => !doomed.has(key)))
      });
    }
  }
  return { writes, removed };
};

/** Why `--delete-old` needs `--released`: the source check alone passes as soon as step 3 merges. */
export const RELEASE_GATE =
  "pass --released only after the viewer release that reads the shared keys has replaced the " +
  "previous release everywhere (all three sites), so no deployed viewer still reads the old keys.";

/**
 * Removes every mapped old key from every locale, `en` included. Refuses unless `released`
 * confirms the release gate (`RELEASE_GATE`), while the viewer source (`root`) still has a
 * mapped key, while a locale lacks a complete shared file, and,
 * unless `force`, while a translated old value would be lost because its shared value is
 * still the English.
 */
export const deleteOldKeys = async (
  target,
  { dryRun = false, force = false, released = false, root = sourceRoot } = {}
) => {
  if (!released) throw new Error(`Refusing to delete old keys: ${RELEASE_GATE}`);
  const read = createReader();
  const locales = await listLocales(target);
  const sharedEnglish = await read(sharedPath(target, "en"));
  if (!sharedEnglish) throw new Error(`${sharedPath(target, "en")} is missing.`);

  const inSource = await findKeysStillInSource(read, root);
  if (inSource.length > 0) refuse("the viewer source still has these keys:", inSource);
  const incomplete = await findIncompleteLocales(read, target, locales, sharedEnglish);
  if (incomplete.length > 0) refuse("shared/shared.json is missing or incomplete in:", incomplete);
  const lost = await findLostTranslations(read, target, locales, sharedEnglish, root);
  if (lost.length > 0 && !force) {
    refuse("these translations are not in shared/shared.json (use --force to drop them):", lost);
  }

  const { writes, removed } = await planDeletions(read, target, locales);
  if (!dryRun) {
    for (const { filePath, messages } of writes) await writeFile(filePath, serialize(messages));
  }
  return { locales, removed, files: writes.length, lost: lost.length };
};

const quote = (value) => JSON.stringify(value);

export const formatMigrationReport = (
  { sharedEnglishFrom, locales, results, warnings },
  dryRun
) => {
  const lines = warnings.map((warning) => `Warning: ${warning}`);
  if (sharedEnglishFrom !== "target") {
    lines.push(
      "Note: en/shared/shared.json is not in the target yet; using the viewer source English."
    );
  }
  for (const { locale, key, rejected } of results) {
    for (const { id, value } of rejected) {
      lines.push(`placeholder mismatch ${locale} ${key}: ${id} ${quote(value)} skipped`);
    }
  }
  const conflicts = results.filter(({ conflict }) => conflict);
  for (const { locale, key, candidates, winner } of conflicts) {
    const options = candidates.map(({ id, value }) => `${id} ${quote(value)}`).join(" | ");
    lines.push(`conflict ${locale} ${key}: ${options} -> ${winner}`);
  }
  const count = (source) => results.filter((result) => result.source === source).length;
  const rejectedCount = results.reduce((total, { rejected }) => total + rejected.length, 0);
  lines.push(
    `${dryRun ? "Would write" : "Wrote"} ${locales.length} locale files with ${results.length} values: ` +
      `${count("candidate")} from old keys, ${count("override")} from overrides, ` +
      `${count("existing")} kept, ${count("english")} English; ` +
      `${conflicts.length} conflicts, ${rejectedCount} placeholder mismatches skipped.`
  );
  return lines.join("\n");
};

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

if (isMainModule) {
  const { values } = parseArgs({
    options: {
      target: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      "delete-old": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      released: { type: "boolean", default: false },
      overrides: { type: "string" }
    }
  });
  if (!values.target) {
    throw new Error(
      "Usage: migrate-shared-keys.mjs --target <translations dir> [--dry-run] [--overrides <json>] [--delete-old --released [--force]]"
    );
  }
  const target = path.resolve(values.target);
  const dryRun = values["dry-run"];
  if (values["delete-old"]) {
    const { locales, removed, files } = await deleteOldKeys(target, {
      dryRun,
      force: values.force,
      released: values.released
    });
    console.log(
      `${dryRun ? "Would remove" : "Removed"} ${removed} old keys from ${files} files in ${locales.length} locales.`
    );
  } else {
    const overrides = values.overrides
      ? JSON.parse(await readFile(path.resolve(values.overrides), "utf8"))
      : {};
    console.log(
      formatMigrationReport(await migrateSharedKeys(target, { dryRun, overrides }), dryRun)
    );
  }
}
