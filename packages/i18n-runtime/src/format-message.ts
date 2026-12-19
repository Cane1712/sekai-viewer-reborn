import { IntlMessageFormat } from "intl-messageformat";

/** Message values; `count` is the conventional plural argument and must be a number. */
export type I18nMessageValues = { count?: number } & Record<string, string | number>;
export type I18nFormatter = (key: string, values: I18nMessageValues, fallback?: string) => string;

const FALLBACK_FORMAT_LOCALE = "en";
const MAX_CACHED_MESSAGES = 1000;
const MAX_CACHED_LOCALES = 100;
// An ICU argument with a type, such as `{count, plural, …}`; plain `{name}`
// placeholders never take the ICU path, so legacy translations render as before.
const ICU_ARGUMENT_PATTERN = /\{\s*[^\s{},]+\s*,/;
const ICU_CHOICE_PATTERN = /\{\s*([^\s{},]+)\s*,\s*(plural|selectordinal|select)\s*,/;
const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
const PLACEHOLDER_SPLIT_PATTERN = /(\{\w+\})/;
const PLACEHOLDER_ONLY_PATTERN = /^\{\w+\}$/;
const INTEGER_PATTERN = /^-?\d+$/;
const PLURAL_ELEMENT_TYPE = 6;
const SELECT_ELEMENT_TYPE = 5;
const MAX_REDUCED_CHOICES = 20;

type AstElement = {
  type: number;
  value?: string;
  options?: Record<string, { value: AstElement[] }>;
};
type CompiledMessage = { format: IntlMessageFormat; pluralArguments: readonly string[] };

const formatLocaleCache = new Map<string, string>();
const numberFormatCache = new Map<string, Intl.NumberFormat>();
// Compiled messages are a pure memo of immutable inputs; `null` marks a message
// that does not parse, so it is not reparsed on every render.
const compiledMessageCache = new Map<string, CompiledMessage | null>();

const setBounded = <Value>(cache: Map<string, Value>, key: string, value: Value, max: number) => {
  if (cache.size >= max) cache.clear();
  cache.set(key, value);
};

const findPluralRulesLocale = (candidate: string): string | undefined => {
  try {
    return Intl.PluralRules.supportedLocalesOf([candidate])[0];
  } catch {
    return undefined;
  }
};

/** Maps an app locale id (`ja-JP`, `zh-TW`, `zh_CN`) to a locale `Intl` supports. */
export const resolveFormatLocale = (localeValue: string): string => {
  const cached = formatLocaleCache.get(localeValue);
  if (cached) return cached;

  const candidate = localeValue.trim().replaceAll("_", "-");
  const [language = ""] = candidate.split("-");
  const resolved =
    (candidate && findPluralRulesLocale(candidate)) ||
    (language && findPluralRulesLocale(language)) ||
    FALLBACK_FORMAT_LOCALE;
  setBounded(formatLocaleCache, localeValue, resolved, MAX_CACHED_LOCALES);
  return resolved;
};

const formatNumber = (value: number, locale: string): string => {
  let numberFormat = numberFormatCache.get(locale);
  if (!numberFormat) {
    numberFormat = new Intl.NumberFormat(locale);
    setBounded(numberFormatCache, locale, numberFormat, MAX_CACHED_LOCALES);
  }
  return numberFormat.format(value);
};

// One pass, so a value that itself contains `{name}` is not substituted again. Numbers are
// grouped like ICU `#`, so a plain translation such as "{count}件" reads like the plural.
const replacePlaceholders = (message: string, values: I18nMessageValues, locale: string): string =>
  message.replace(PLACEHOLDER_PATTERN, (placeholder, name: string) => {
    if (!Object.hasOwn(values, name)) return placeholder;
    const value = values[name];
    if (typeof value !== "number") return String(value);
    return Number.isFinite(value) ? formatNumber(value, locale) : placeholder;
  });

/** A finite number, or a plain integer string such as "12"; anything else cannot select. */
const toPluralNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return typeof value === "string" && INTEGER_PATTERN.test(value) ? Number(value) : null;
};

const collectPluralArguments = (elements: readonly AstElement[], names: Set<string>) => {
  for (const element of elements) {
    if (element.type !== PLURAL_ELEMENT_TYPE && element.type !== SELECT_ELEMENT_TYPE) continue;
    if (element.type === PLURAL_ELEMENT_TYPE && element.value) names.add(element.value);
    for (const option of Object.values(element.options ?? {})) {
      collectPluralArguments(option.value, names);
    }
  }
  return names;
};

const pluralRulesCache = new Map<string, Intl.PluralRules>();

const getPluralRules = (
  locales?: string | string[],
  options?: Intl.PluralRulesOptions
): Intl.PluralRules => {
  const pluralLocale = Array.isArray(locales) ? locales[0] : locales;
  const cacheKey = `${pluralLocale}\u0000${options?.type ?? "cardinal"}`;
  let pluralRules = pluralRulesCache.get(cacheKey);
  if (!pluralRules) {
    pluralRules = new Intl.PluralRules(pluralLocale, options);
    setBounded(pluralRulesCache, cacheKey, pluralRules, MAX_CACHED_LOCALES);
  }
  return pluralRules;
};

// Replaces all of intl-messageformat's default formatters, so all three are given.
const messageFormatters = {
  getNumberFormat: (locales?: string | string[], options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locales, options),
  getDateTimeFormat: (...args: ConstructorParameters<typeof Intl.DateTimeFormat>) =>
    new Intl.DateTimeFormat(...args),
  getPluralRules
};

// Numbers keep the visitor's locale while plurals are chosen by `pluralLocale`'s rules.
const formattersWithPlurals = (pluralLocale: string) => ({
  ...messageFormatters,
  getPluralRules: (_locales?: string | string[], options?: Intl.PluralRulesOptions) =>
    getPluralRules(pluralLocale, options)
});

const compileMessage = (
  message: string,
  locale: string,
  pluralLocale: string
): CompiledMessage | null => {
  const cacheKey = `${locale}\u0000${pluralLocale}\u0000${message}`;
  const cached = compiledMessageCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let compiled: CompiledMessage | null;
  try {
    const format = new IntlMessageFormat(message, locale, undefined, {
      ignoreTag: true,
      formatters: pluralLocale === locale ? messageFormatters : formattersWithPlurals(pluralLocale)
    });
    const pluralArguments = [
      ...collectPluralArguments(format.getAst() as AstElement[], new Set<string>())
    ];
    compiled = { format, pluralArguments };
  } catch {
    compiled = null;
  }
  if (compiledMessageCache.size >= MAX_CACHED_MESSAGES) {
    const oldestKey = compiledMessageCache.keys().next().value;
    if (oldestKey !== undefined) compiledMessageCache.delete(oldestKey);
  }
  compiledMessageCache.set(cacheKey, compiled);
  return compiled;
};

/** Formats `message`, or returns `null` when it does not parse or a plural value is unusable. */
const tryFormat = (
  message: string,
  values: I18nMessageValues,
  locale: string,
  pluralLocale = locale
): string | null => {
  if (!ICU_ARGUMENT_PATTERN.test(message)) return replacePlaceholders(message, values, locale);

  const compiled = compileMessage(message, locale, pluralLocale);
  if (!compiled) return null;

  const formatValues: Record<string, string | number> = { ...values };
  for (const name of compiled.pluralArguments) {
    const value = toPluralNumber(values[name]);
    if (value === null) return null;
    formatValues[name] = value;
  }
  try {
    const formatted = compiled.format.format<string>(formatValues);
    return Array.isArray(formatted) ? formatted.join("") : String(formatted);
  } catch {
    return null;
  }
};

const findClosingBrace = (text: string, openIndex: number): number => {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}" && --depth === 0) return index;
  }
  return text.length;
};

type ParsedChoice = { branches: Map<string, string>; end: number };

const skipWhitespace = (text: string, index: number): number => {
  let next = index;
  while (next < text.length && /\s/.test(text[next] ?? "")) next += 1;
  return next;
};

/** Reads the `selector {branch}` pairs after a choice header, up to its closing brace. */
const parseChoiceBranches = (text: string, start: number): ParsedChoice => {
  const branches = new Map<string, string>();
  let index = start;
  while (index < text.length) {
    index = skipWhitespace(text, index);
    if (index >= text.length) break;
    if (text[index] === "}") return { branches, end: index + 1 };
    const selector = /^[^\s{}]+/.exec(text.slice(index))?.[0];
    if (!selector) break;
    index = skipWhitespace(text, index + selector.length);
    if (selector.startsWith("offset:")) continue;
    if (text[index] !== "{") break;
    const closeIndex = findClosingBrace(text, index);
    branches.set(selector, text.slice(index + 1, closeIndex));
    index = closeIndex + 1;
  }
  return { branches, end: index };
};

const selectCategory = (
  kind: string,
  value: unknown,
  number: number | null,
  locale: string
): string | undefined => {
  if (number !== null) {
    const type = kind === "selectordinal" ? "ordinal" : "cardinal";
    return getPluralRules(locale, { type }).select(number);
  }
  if (kind === "select" && value !== undefined) return String(value);
  return undefined;
};

const pickBranch = (
  branches: Map<string, string>,
  number: number | null,
  category: string | undefined
): string => {
  const exact = number === null ? undefined : branches.get(`=${number}`);
  const selected = category === undefined ? undefined : branches.get(category);
  return exact ?? selected ?? branches.get("other") ?? branches.values().next().value ?? "";
};

const renderBranch = (
  branch: string,
  kind: string,
  name: string,
  number: number | null,
  locale: string
): string => {
  if (kind === "select") return branch;
  const pound = number === null ? `{${name}}` : formatNumber(number, locale);
  return branch.replaceAll("#", pound);
};

/** Removes braces that are not part of a `{name}` placeholder. */
const removeStrayBraces = (text: string): string =>
  text
    .split(PLACEHOLDER_SPLIT_PATTERN)
    .map((part) => (PLACEHOLDER_ONLY_PATTERN.test(part) ? part : part.replaceAll(/[{}]/g, "")))
    .join("");

/** Replaces the first plural or select in `text` with plain text, or returns `null`. */
const reduceFirstChoice = (
  text: string,
  values: I18nMessageValues,
  locale: string,
  pluralLocale: string
): string | null => {
  const match = ICU_CHOICE_PATTERN.exec(text);
  if (!match) return null;
  const [header, name = "", kind = "plural"] = match;
  const { branches, end } = parseChoiceBranches(text, match.index + header.length);
  const value = values[name];
  const number = kind === "select" ? null : toPluralNumber(value);
  const branch = pickBranch(branches, number, selectCategory(kind, value, number, pluralLocale));
  return (
    text.slice(0, match.index) + renderBranch(branch, kind, name, number, locale) + text.slice(end)
  );
};

/**
 * Last resort for a message that cannot be formatted: replaces each plural or select with
 * the branch its value selects (or `other`), so no ICU syntax reaches the page.
 */
const reduceChoices = (
  message: string,
  values: I18nMessageValues,
  locale: string,
  pluralLocale = locale
): string => {
  let text = message;
  for (let round = 0; round < MAX_REDUCED_CHOICES; round += 1) {
    const reduced = reduceFirstChoice(text, values, locale, pluralLocale);
    if (reduced === null) break;
    text = reduced;
  }
  return removeStrayBraces(replacePlaceholders(text, values, locale)).replaceAll("''", "'");
};

/**
 * Formats a translated message with ICU plural support. Messages without ICU arguments only
 * get their `{name}` placeholders replaced; number values are formatted for the locale.
 * When the message does not parse or format (a malformed translation, a missing value, or a
 * plural value that is not a number), the English `fallbackMessage` is formatted instead;
 * if that fails too, plurals and selects are reduced to plain text. It never throws.
 * Pass `pluralLocaleValue` to choose plurals by another locale's rules, for a message that is
 * not in the visitor's language; numbers still follow `localeValue`.
 */
export const formatMessage = (
  message: string,
  values: I18nMessageValues,
  localeValue: string,
  fallbackMessage?: string,
  pluralLocaleValue?: string
): string => {
  const locale = resolveFormatLocale(localeValue);
  const pluralLocale =
    pluralLocaleValue === undefined ? locale : resolveFormatLocale(pluralLocaleValue);
  const formatted = tryFormat(message, values, locale, pluralLocale);
  if (formatted !== null) return formatted;

  if (fallbackMessage !== undefined && fallbackMessage !== message) {
    const fallback = tryFormat(fallbackMessage, values, FALLBACK_FORMAT_LOCALE);
    if (fallback !== null) return fallback;
  }
  return reduceChoices(message, values, locale, pluralLocale);
};

/**
 * Wraps a key translator so the looked-up message is formatted for the locale. Pass the
 * English source messages so a translation that cannot be formatted falls back to English.
 * A key the locale has no translation for comes back as its English source message, which is
 * formatted with English plural rules ("1 ticket", not "1 tickets" under a one-form locale)
 * and the locale's numbers.
 */
export const createI18nFormatter =
  (
    localeValue: string,
    translate: (key: string, fallback?: string) => string,
    sourceMessages?: Readonly<Record<string, string>>
  ): I18nFormatter =>
  (key, values, fallback) => {
    const message = translate(key, fallback);
    const source = sourceMessages?.[key];
    const pluralLocale =
      source !== undefined && message === source ? FALLBACK_FORMAT_LOCALE : undefined;
    return formatMessage(message, values, localeValue, source ?? fallback, pluralLocale);
  };
