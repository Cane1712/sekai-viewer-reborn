// The UI locale registry shared by every site, and how a saved value or a browser
// language tag maps onto it. Pure functions only: safe on the server and in the browser.

export const supportedUiLocales = ["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"] as const;

export type SupportedUiLocale = (typeof supportedUiLocales)[number];

export const DEFAULT_UI_LOCALE: SupportedUiLocale = "en";

const repoLocaleOverrides: Partial<Record<SupportedUiLocale, string>> = {
  "ja-JP": "ja",
  "ko-KR": "ko"
};

export const repoLocaleByUiLocale = Object.fromEntries(
  supportedUiLocales.map((locale) => [locale, repoLocaleOverrides[locale] ?? locale])
) as Record<SupportedUiLocale, string>;

const supportedUiLocaleByCaseInsensitiveCode = new Map<string, SupportedUiLocale>(
  supportedUiLocales.map((locale) => [locale.toLowerCase(), locale])
);

const supportedUiLocaleByLanguage = new Map<string, SupportedUiLocale>();
for (const locale of supportedUiLocales) {
  const [language] = locale.toLowerCase().split("-");
  if (language && !supportedUiLocaleByLanguage.has(language)) {
    supportedUiLocaleByLanguage.set(language, locale);
  }
}

/**
 * The UI locale each primary language subtag reads as, as `matchUiLocale` does for every
 * language but Chinese, whose script and region decide. Written into the inline head script.
 */
export const uiLocaleByPrimaryLanguage: Readonly<Record<string, SupportedUiLocale>> =
  Object.fromEntries([...supportedUiLocaleByLanguage].filter(([language]) => language !== "zh"));

const traditionalChineseRegions = new Set(["tw", "hk", "mo"]);

/**
 * Matches one BCP 47 language tag (for example a `navigator.languages` entry or
 * an `Accept-Language` range) to the closest supported UI locale, or `null`
 * when no supported locale speaks that language. Script and region decide the
 * Chinese variant: Cantonese reads Traditional Chinese unless written in the
 * Simplified script. Other languages match by their primary language subtag.
 */
export const matchUiLocale = (tag: string | null | undefined): SupportedUiLocale | null => {
  const normalizedTag = tag?.trim().replaceAll("_", "-").toLowerCase();
  if (!normalizedTag) return null;

  const exactLocale = supportedUiLocaleByCaseInsensitiveCode.get(normalizedTag);
  if (exactLocale) return exactLocale;

  const subtags = normalizedTag.split("-");
  const primary = subtags[0] ?? "";
  // Mandarin (cmn) and Cantonese (yue) are read like zh.
  const language = primary === "cmn" || primary === "yue" ? "zh" : primary;
  if (!/^[a-z]{2,3}$/.test(language)) return null;
  if (language !== "zh") {
    return (
      supportedUiLocaleByCaseInsensitiveCode.get(language) ??
      supportedUiLocaleByLanguage.get(language) ??
      null
    );
  }

  // language[-extlang][-script][-region]; later subtags do not affect the match.
  let index = 1;
  if (/^[a-z]{3}$/.test(subtags[index] ?? "")) index += 1;
  const script = /^[a-z]{4}$/.test(subtags[index] ?? "") ? subtags[index++] : undefined;
  const region = /^(?:[a-z]{2}|\d{3})$/.test(subtags[index] ?? "") ? subtags[index] : undefined;
  // Cantonese, also as the extlang form zh-yue, is mostly written in Traditional Chinese.
  const cantonese = primary === "yue" || subtags[1] === "yue";

  if (script === "hant" || (cantonese && script !== "hans")) return "zh-TW";
  return script === undefined && region !== undefined && traditionalChineseRegions.has(region)
    ? "zh-TW"
    : "zh-CN";
};

/**
 * The stored-preference reading of `normalizeUiLocale`, with `null` for a value
 * it does not recognize. A saved value is read like a browser language tag, so a
 * legacy `ja`, `zh-HK`, or `yue` still finds its locale.
 */
export const findStoredUiLocale = (value: string | null | undefined): SupportedUiLocale | null =>
  matchUiLocale(value);

export const normalizeUiLocale = (
  value: string | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): SupportedUiLocale => findStoredUiLocale(value) ?? fallback;

/**
 * Resolves the UI locale in the browser: the first recognized saved value (for
 * example the shared locale cookie, then a site's legacy cookie), then the first
 * supported entry of the browser's languages (`navigator.languages`, already in
 * preference order), then `fallback`. Values are read like `normalizeUiLocale`.
 */
export const resolveBrowserUiLocale = (
  savedValues: readonly (string | null | undefined)[],
  browserLanguages: readonly string[] | null | undefined,
  fallback: SupportedUiLocale = DEFAULT_UI_LOCALE
): SupportedUiLocale => {
  for (const value of savedValues) {
    const saved = findStoredUiLocale(value);
    if (saved) return saved;
  }
  for (const tag of browserLanguages ?? []) {
    const locale = matchUiLocale(tag);
    if (locale) return locale;
  }
  return fallback;
};

export type UiLocaleDirection = "ltr" | "rtl";

// No supported UI locale is written right to left.
export const getUiLocaleDirection: (localeValue: string) => UiLocaleDirection = () => "ltr";

/** Native display name of every shared UI locale, for language selectors. */
export const uiLocaleNameByCode: Record<SupportedUiLocale, string> = {
  en: "English",
  "ja-JP": "日本語",
  "ko-KR": "한국어",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文"
};
