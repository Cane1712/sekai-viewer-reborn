import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { findInvalidPluralMessages, formatInvalidPluralMessages } from "./icu-plural.mjs";

/**
 * The content-site keys whose singular used to live in a separate `…One` key. The English
 * source now holds both forms as one ICU plural in the main key.
 */
export const pluralOnePairs = [
  {
    namespace: "character",
    key: "characterMissionGoalCount",
    oneKey: "characterMissionGoalCountOne"
  },
  {
    namespace: "character",
    key: "characterUnitMemberCount",
    oneKey: "characterUnitMemberCountOne"
  },
  { namespace: "honor", key: "honor.titleCount", oneKey: "honor.titleCountOne" },
  { namespace: "honor", key: "honor.groupTotal", oneKey: "honor.groupTotalOne" },
  { namespace: "mission", key: "mission.totalCount", oneKey: "mission.totalCountOne" },
  { namespace: "mission", key: "mission.levelCount", oneKey: "mission.levelCountOne" }
];

const COUNT_TOKEN = "\uE000";
const COUNT_PLACEHOLDER_PATTERN = /\{count\}/g;
const STANDALONE_ONE_PATTERN = /(?<![\d.,])1(?![\d.,])/g;
const PLACEHOLDER_SPLIT_PATTERN = /(\{\w+\})/;
const PLACEHOLDER_ONLY_PATTERN = /^\{\w+\}$/;
const ICU_SYNTAX_RUN_PATTERN = /[#{}<>]+/g;
const ICU_CHOICE_PATTERN = /\{\s*[^\s{},]+\s*,\s*(?:plural|selectordinal|select)\s*,/;

const hasOnlyOtherForm = (locale) => {
  const [supported] = Intl.PluralRules.supportedLocalesOf([locale]);
  const [language] = locale.split("-");
  const resolved = supported ?? Intl.PluralRules.supportedLocalesOf([language])[0] ?? "en";
  const categories = new Intl.PluralRules(resolved).resolvedOptions().pluralCategories;
  return categories.length === 1 && categories[0] === "other";
};

// Turns plain text with COUNT_TOKEN marks into an ICU branch that renders the same text:
// `{name}` placeholders stay arguments, every apostrophe is doubled, runs of `#`, `{`, `}`,
// `<`, and `>` are quoted, and the token becomes `#`.
const toBranch = (text) =>
  text
    .split(PLACEHOLDER_SPLIT_PATTERN)
    .map((part) =>
      PLACEHOLDER_ONLY_PATTERN.test(part)
        ? part
        : part.replaceAll("'", "''").replace(ICU_SYNTAX_RUN_PATTERN, (run) => `'${run}'`)
    )
    .join("")
    .replaceAll(COUNT_TOKEN, "#");

const markCount = (text) => text.replace(COUNT_PLACEHOLDER_PATTERN, COUNT_TOKEN);

/** Marks the singular's number: `{count}`, or its only standalone `1`; `null` if neither. */
const markSingular = (text) => {
  if (text.includes("{count}")) return markCount(text);
  const ones = text.match(STANDALONE_ONE_PATTERN) ?? [];
  return ones.length === 1 ? text.replace(STANDALONE_ONE_PATTERN, COUNT_TOKEN) : null;
};

/**
 * Migrates one locale's namespace dictionary: merges each `…One` key into its main key as
 * an ICU plural and removes the `…One` key. Returns the new messages and what changed.
 */
export const migrateNamespaceMessages = (locale, namespace, messages) => {
  const replacements = new Map();
  const removedKeys = new Set();
  const changes = [];

  for (const { key, oneKey } of pluralOnePairs.filter((pair) => pair.namespace === namespace)) {
    if (!(oneKey in messages)) continue;
    removedKeys.add(oneKey);
    const main = messages[key];
    const one = messages[oneKey];

    if (typeof main !== "string") {
      changes.push({ key, action: "removed-one-without-main" });
      continue;
    }
    if (ICU_CHOICE_PATTERN.test(main)) {
      changes.push({ key, action: "already-plural" });
      continue;
    }
    if (hasOnlyOtherForm(locale)) {
      changes.push({ key, action: "kept-plain-other-only" });
      continue;
    }
    const other = toBranch(markCount(main));
    const markedOne = markSingular(one);
    const oneBranch = toBranch(markedOne ?? one);
    if (oneBranch === other) {
      changes.push({ key, action: "kept-plain-identical" });
      continue;
    }
    // Without a number to substitute, the text only fits exactly one, not every `one` value.
    const selector = markedOne === null ? "=1" : "one";
    replacements.set(key, `{count, plural, ${selector} {${oneBranch}} other {${other}}}`);
    changes.push({ key, action: "plural", ...(markedOne === null ? { noNumber: one } : {}) });
  }

  const migrated = Object.fromEntries(
    Object.entries(messages)
      .filter(([key]) => !removedKeys.has(key))
      .map(([key, value]) => [key, replacements.get(key) ?? value])
  );
  const invalid = findInvalidPluralMessages(
    Object.fromEntries([...replacements.keys()].map((key) => [key, migrated[key]]))
  );
  if (invalid.length > 0) {
    throw new Error(formatInvalidPluralMessages(`${locale}/${namespace}.json`, invalid));
  }
  return { messages: migrated, changes };
};

const readJsonIfExists = async (filePath) => {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
};

/** Migrates every `<target>/<locale>/<namespace>.json`; writes nothing when `dryRun`. */
export const migrateTranslations = async (target, { dryRun = false } = {}) => {
  const namespaces = [...new Set(pluralOnePairs.map((pair) => pair.namespace))];
  const summary = [];
  const writes = [];
  const locales = (await readdir(target, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();

  for (const locale of locales) {
    const localeChanges = [];
    for (const namespace of namespaces) {
      const filePath = path.join(target, locale, `${namespace}.json`);
      const messages = await readJsonIfExists(filePath);
      if (!messages) continue;
      // Throws on invalid output before any file is written.
      const result = migrateNamespaceMessages(locale, namespace, messages);
      if (result.changes.length === 0) continue;
      localeChanges.push(...result.changes);
      writes.push({ filePath, messages: result.messages });
    }
    if (localeChanges.length > 0) summary.push({ locale, changes: localeChanges });
  }
  if (!dryRun) {
    for (const { filePath, messages } of writes) {
      await writeFile(filePath, `${JSON.stringify(messages, null, 2)}\n`);
    }
  }
  return summary;
};

export const formatSummary = (summary, dryRun) => {
  const lines = summary.map(
    ({ locale, changes }) =>
      `${locale}: ${changes
        .map(
          ({ key, action, noNumber }) =>
            `${key} ${action}${noNumber === undefined ? "" : ` (no number in "${noNumber}", uses =1)`}`
        )
        .join("; ")}`
  );
  const keys = summary.reduce((total, { changes }) => total + changes.length, 0);
  lines.push(`${dryRun ? "Would migrate" : "Migrated"} ${keys} keys in ${summary.length} locales.`);
  return lines.join("\n");
};

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

if (isMainModule) {
  const { values } = parseArgs({
    options: { target: { type: "string" }, "dry-run": { type: "boolean", default: false } }
  });
  if (!values.target) {
    throw new Error("Usage: migrate-plural-one-keys.mjs --target <translations dir> [--dry-run]");
  }
  const dryRun = values["dry-run"];
  console.log(
    formatSummary(await migrateTranslations(path.resolve(values.target), { dryRun }), dryRun)
  );
}
