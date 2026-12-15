// Game text is shown in the region's original language with a community translation under it,
// per the Settings content translation mode. Strings are looked up by `namespace:key`. This module
// holds the parts without state; `content-translation.svelte.ts` loads the sources in the browser.

export const CONTENT_TRANS_MODES = ["original", "translated", "both"] as const;
export type ContentTransMode = (typeof CONTENT_TRANS_MODES)[number];
export const DEFAULT_CONTENT_TRANS_MODE: ContentTransMode = "both";
/** Where the browser kept the mode before the shared cookie; still read. */
export const CONTENT_TRANS_MODE_STORAGE_KEY = "classic_content_trans_mode";
/**
 * The shared cookie the browser keeps the mode in, so the content site and the tools read the
 * same choice. Only the browser reads it; the server never does.
 */
export const CONTENT_TRANS_MODE_COOKIE_NAME = "sekai_content_trans_mode";

/** Community translation files: `<base>/<language>/<namespace>.json`. */
export const CONTENT_TRANSLATION_BASE_URL = "https://i18n-json.sekai.best";
/** The fallback language for content strings. */
export const CONTENT_TRANSLATION_FALLBACK_LANGUAGE = "ja";

/** The mode `value` names, or null when it names none. */
export const parseContentTransMode = (value: string | null | undefined): ContentTransMode | null =>
  (CONTENT_TRANS_MODES as readonly string[]).includes(value ?? "")
    ? (value as ContentTransMode)
    : null;

/**
 * One namespace's extra names for a language, from the optional extra names source
 * (`<base>/<language>/<namespace>.json`): `first` is consulted before the community file, `last`
 * after it. Keys are the community files' keys (flat, so `1.firstName` is one key).
 */
export type ExtraContentNames = {
  first: Record<string, string> | null;
  last: Record<string, string> | null;
};

/** No extra names: what a missing (404) extra names file means. */
export const NO_EXTRA_CONTENT_NAMES: ExtraContentNames = { first: null, last: null };

const isStringRecord = (value: unknown): value is Record<string, string> =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value).every((entry) => typeof entry === "string");

/** An extra names file's body, or null when it is not one. */
export const parseExtraContentNames = (value: unknown): ExtraContentNames | null => {
  if (value === null || typeof value !== "object") return null;
  const { first, last } = value as { first?: unknown; last?: unknown };
  const part = (entry: unknown): Record<string, string> | null | undefined =>
    entry === null || entry === undefined ? null : isStringRecord(entry) ? entry : undefined;
  const parsedFirst = part(first);
  const parsedLast = part(last);
  if (parsedFirst === undefined || parsedLast === undefined) return null;
  return { first: parsedFirst, last: parsedLast };
};

/** `value` without its trailing slashes (a loop: a `/\/+$/` regex backtracks on long runs). */
const withoutTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
};

/**
 * The address of a pair's extra names file under `baseUrl` (used as given, not under the app's
 * base path), or null when no source is configured. The file is shaped
 * `{ "first": {...} | null, "last": {...} | null }`.
 */
export const extraContentNamesUrl = (
  language: string,
  namespace: string,
  baseUrl: string | null | undefined
): string | null => {
  const base = withoutTrailingSlashes((baseUrl ?? "").trim());
  if (!base) return null;
  return `${base}/${encodeURIComponent(language)}/${encodeURIComponent(namespace)}.json`;
};

/** A `{{…}}` placeholder; braces are kept out of its body so matching stays linear. */
const PLACEHOLDER = /\{\{([^{}]*)\}\}/g;

/** The name inside a placeholder: trimmed, without i18next's unescaped marker `-`. */
const placeholderName = (inner: string): string => {
  const trimmed = inner.trim();
  const unescaped = trimmed.startsWith("-") ? trimmed.slice(1).trimStart() : trimmed;
  return unescaped || trimmed;
};

/**
 * Fills `{{name}}` placeholders (release conditions, mission sentences); i18next's
 * unescaped form `{{- name}}` reads the same value.
 */
export const interpolateContentTranslation = (
  text: string,
  values: Record<string, string | number>
): string =>
  text.replace(PLACEHOLDER, (match, inner: string) => {
    const name = placeholderName(inner);
    return Object.hasOwn(values, name) ? String(values[name]) : match;
  });

export type ContentTransLines = {
  first: string;
  /** `null` for one line. */
  second: string | null;
};

/** Text compared for sameness: Unicode NFKC, whitespace runs collapsed, ends trimmed. */
const comparableText = (text: string): string => text.normalize("NFKC").replace(/\s+/g, " ").trim();

/**
 * A translation worth showing: a non-empty string that differs from the original once both are
 * normalised (`comparableText`). Anything else counts as no translation.
 */
export const distinctTranslation = (
  original: string,
  translated: string | null | undefined
): string | null => {
  if (typeof translated !== "string") return null;
  const text = comparableText(translated);
  if (!text || text === comparableText(original)) return null;
  return translated.trim();
};

/**
 * The lines to render for a mode. "both" shows a second line only when there really are two
 * languages: a missing, empty or identical translation (for example a Japanese fallback equal
 * to the original) leaves the original alone, once, in every mode. "translated" shows the
 * translation in place of the original when there is one.
 */
export const contentTransLines = (
  mode: ContentTransMode,
  original: string,
  translated: string | null | undefined
): ContentTransLines => {
  const text = mode === "original" ? null : distinctTranslation(original, translated);
  if (text === null) return { first: original, second: null };
  if (mode === "translated") return { first: text, second: null };
  return { first: original, second: text };
};

/** For plain strings (titles, alt text): `original | translated`. */
export const contentTransText = (
  mode: ContentTransMode,
  original: string,
  translated: string | null | undefined
): string => {
  const { first, second } = contentTransLines(mode, original, translated);
  return second === null ? first : `${first} | ${second}`;
};

/** A content key and its placeholder values. */
export type ContentKeyRef = { contentKey: string; values?: Record<string, string | number> };

export type ReleaseConditionFields = {
  id?: number | string | null;
  releaseConditionType?: string | null;
  releaseConditionTypeId?: number | null;
  releaseConditionTypeLevel?: number | null;
  releaseConditionTypeQuantity?: number | null;
};

/**
 * The `release_cond` key: `none_<id>`, `card_level` (level), `unit_rank_<unit id>`
 * (rank), `event_point` (point), else the condition type. Null when a field it needs is missing.
 */
export const releaseConditionContentKey = (
  condition: ReleaseConditionFields | null | undefined
): ContentKeyRef | null => {
  const type = condition?.releaseConditionType;
  if (!condition || !type) return null;
  const level = condition.releaseConditionTypeLevel;
  switch (type) {
    case "none":
      return condition.id === null || condition.id === undefined
        ? null
        : { contentKey: `release_cond:none_${condition.id}` };
    case "card_level":
      return typeof level === "number"
        ? { contentKey: "release_cond:card_level", values: { level } }
        : null;
    case "unit_rank":
      return typeof level === "number" && typeof condition.releaseConditionTypeId === "number"
        ? {
            contentKey: `release_cond:unit_rank_${condition.releaseConditionTypeId}`,
            values: { rank: level }
          }
        : null;
    case "event_point":
      return typeof condition.releaseConditionTypeQuantity === "number"
        ? {
            contentKey: "release_cond:event_point",
            values: { point: condition.releaseConditionTypeQuantity }
          }
        : null;
    default:
      return { contentKey: `release_cond:${type}` };
  }
};

/** The namespace and key of `namespace:key`, or null when it has no namespace. */
export const splitContentKey = (contentKey: string): { namespace: string; key: string } | null => {
  const separator = contentKey.indexOf(":");
  if (separator <= 0) return null;
  return { namespace: contentKey.slice(0, separator), key: contentKey.slice(separator + 1) };
};

/** The community files' language folder for a UI locale. */
export const contentTranslationLanguage = (uiLocale: string): string => {
  const [language = "en"] = uiLocale.split("-");
  switch (language) {
    case "ja":
    case "ko":
    case "es":
    case "vi":
    case "he":
    case "sk":
    case "ca":
      return language;
    // The community files have no "pt" folder; Portuguese reads the Brazilian one.
    case "pt":
      return uiLocale === "pt" ? "pt-BR" : uiLocale;
    default:
      return uiLocale;
  }
};

export type ContentTranslationFile = Record<string, unknown>;

export const isContentTranslationFile = (value: unknown): value is ContentTranslationFile =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** How long one request to a community or extra names file may take. */
export const CONTENT_TRANSLATION_FETCH_TIMEOUT_MS = 8_000;

/** One community namespace file: a 404 is an empty namespace, any other failure `null`. */
export const fetchContentTranslationFile = async (
  language: string,
  namespace: string,
  fetcher: typeof fetch
): Promise<ContentTranslationFile | null> => {
  const url = `${CONTENT_TRANSLATION_BASE_URL}/${encodeURIComponent(language)}/${encodeURIComponent(namespace)}.json`;
  try {
    const response = await fetcher(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(CONTENT_TRANSLATION_FETCH_TIMEOUT_MS)
    });
    if (response.status === 404) return {};
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return isContentTranslationFile(payload) ? payload : null;
  } catch {
    return null;
  }
};

/** A string at `key`: the key itself, else a dotted path (`1.givenName`), as i18next reads it. */
export const readTranslationKey = (file: ContentTranslationFile, key: string): string | null => {
  const direct = file[key];
  if (typeof direct === "string") return direct;
  let node: unknown = file;
  for (const part of key.split(".")) {
    if (!isContentTranslationFile(node)) return null;
    node = node[part];
  }
  return typeof node === "string" ? node : null;
};

/** Languages that put the family name first. */
const FAMILY_NAME_FIRST = new Set(["zh-CN", "zh-TW", "ko", "ja", "id", "ms"]);

/**
 * The `character_name` file's family and given names of `id`, in the order the language uses;
 * null when the file has neither.
 */
export const composeCharacterName = (
  file: ContentTranslationFile,
  id: string,
  language: string
): string | null => {
  const first = readTranslationKey(file, `${id}.firstName`);
  const given = readTranslationKey(file, `${id}.givenName`);
  if (!first && !given) return null;
  const parts = FAMILY_NAME_FIRST.has(language) ? [first, given] : [given, first];
  return parts.filter(Boolean).join(" ");
};
