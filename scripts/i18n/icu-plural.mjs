import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The apps format messages with the i18n runtime's intl-messageformat, so the check parses
// with the same copy.
const { IntlMessageFormat } = createRequire(
  path.join(repoRoot, "packages/i18n-runtime/package.json")
)("intl-messageformat");

const CHOICE_ARGUMENT_PATTERN = /\{\s*[^\s{},]+\s*,\s*(?:plural|selectordinal|select)\s*,/;
const ARGUMENT_ELEMENT_TYPE = 1;
const SELECT_ELEMENT_TYPE = 5;
const PLURAL_ELEMENT_TYPE = 6;

const childrenOf = (element) =>
  element.type === PLURAL_ELEMENT_TYPE || element.type === SELECT_ELEMENT_TYPE
    ? Object.values(element.options).flatMap((option) => option.value)
    : [];

const usesArgument = (elements, name) =>
  elements.some(
    (element) =>
      (element.type === ARGUMENT_ELEMENT_TYPE && element.value === name) ||
      usesArgument(childrenOf(element), name)
  );

// A plural branch must show its own number as `#`, which is formatted for the locale.
const findPluralsUsingPlaceholder = (elements) =>
  elements.flatMap((element) => [
    ...(element.type === PLURAL_ELEMENT_TYPE && usesArgument(childrenOf(element), element.value)
      ? [element.value]
      : []),
    ...findPluralsUsingPlaceholder(childrenOf(element))
  ]);

/**
 * Lists source messages with an ICU plural or select that does not parse (the parser also
 * rejects a plural or select without an `other` branch) or whose plural branch writes its
 * own argument as `{count}` instead of `#`. Plain `{name}` messages are skipped.
 */
export const findInvalidPluralMessages = (messages) =>
  Object.entries(messages).flatMap(([key, message]) => {
    if (typeof message !== "string" || !CHOICE_ARGUMENT_PATTERN.test(message)) return [];
    let ast;
    try {
      ast = new IntlMessageFormat(message, "en", undefined, {
        ignoreTag: true,
        requiresOtherClause: true
      }).getAst();
    } catch (error) {
      return [{ key, reason: error instanceof Error ? error.message : String(error) }];
    }
    return findPluralsUsingPlaceholder(ast).map((name) => ({
      key,
      reason: `plural branch uses {${name}} instead of #`
    }));
  });

const NAMED_ELEMENT_TYPES = new Set([1, 2, 3, 4, SELECT_ELEMENT_TYPE, PLURAL_ELEMENT_TYPE]);

const collectArgumentNames = (elements) =>
  elements.flatMap((element) => [
    ...(NAMED_ELEMENT_TYPES.has(element.type) ? [element.value] : []),
    ...collectArgumentNames(childrenOf(element))
  ]);

/**
 * Returns the sorted, distinct argument names a message uses, including those inside plural
 * or select branches, or `null` when the message does not parse. Repeats are ignored because
 * a translation may need more plural branches than English, each repeating `{name}`.
 */
export const messageArgumentNames = (message) => {
  try {
    const ast = new IntlMessageFormat(message, "en", undefined, { ignoreTag: true }).getAst();
    return [...new Set(collectArgumentNames(ast))].sort();
  } catch {
    return null;
  }
};

export const formatInvalidPluralMessages = (label, invalid) =>
  `Invalid ICU plural messages in ${label}:\n${invalid
    .map(({ key, reason }) => `  - ${key}: ${reason}`)
    .join("\n")}`;
