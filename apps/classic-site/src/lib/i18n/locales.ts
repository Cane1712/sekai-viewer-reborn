// The classic skin's interface languages: Reborn's five plus each language whose classic strings
// ship in `translations/<locale>/`, so a language appears once its files are added.
import { matchUiLocale, supportedUiLocales, type SupportedUiLocale } from "@platform/i18n-runtime";

/**
 * Every language of the translation project, with its native name. Codes are BCP 47 tags; the
 * five Reborn languages keep Reborn's codes so the shared locale cookie means the same language
 * in both skins.
 */
export const classicLocaleNames = {
  en: "English",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  "ja-JP": "日本語",
  "ko-KR": "한국어",
  ar: "العربية",
  "ca-ES": "Català",
  cs: "Čeština",
  de: "Deutsch",
  es: "Español",
  "es-419": "Español (Latinoamérica)",
  "es-MX": "Español (México)",
  fr: "Français",
  "he-IL": "עברית",
  id: "Bahasa Indonesia",
  it: "Italiano",
  ms: "Bahasa Melayu",
  nl: "Nederlands",
  pl: "Polski",
  pt: "Português",
  "pt-BR": "Português (Brasil)",
  ro: "Română",
  ru: "Русский",
  "sk-SK": "Slovenčina",
  th: "ไทย",
  tr: "Türkçe",
  uk: "Українська",
  "vi-VN": "Tiếng Việt",
  yue: "粵語"
} as const satisfies Record<string, string>;

export type ClassicLocale = keyof typeof classicLocaleNames;

export const DEFAULT_CLASSIC_LOCALE: ClassicLocale = "en";

export const isClassicLocale = (value: string): value is ClassicLocale =>
  Object.hasOwn(classicLocaleNames, value);

/** Reborn's languages, always offered: Reborn's dictionaries translate their shared keys. */
export const rebornLocales: readonly ClassicLocale[] = supportedUiLocales;

/**
 * The languages offered: Reborn's, then every other classic language that has translated
 * classic strings in `withTranslations`, in the order of `classicLocaleNames`.
 */
export const listOfferedLocales = (withTranslations: Iterable<string>): ClassicLocale[] => {
  const translated = new Set(withTranslations);
  return (Object.keys(classicLocaleNames) as ClassicLocale[]).filter(
    (locale) => rebornLocales.includes(locale) || translated.has(locale)
  );
};

/**
 * The Reborn language whose dictionaries supply Reborn's keys for `locale`: the same language
 * where Reborn has it (Cantonese reads Traditional Chinese), English otherwise.
 */
export const toRebornLocale = (locale: string): SupportedUiLocale => matchUiLocale(locale) ?? "en";

/**
 * Matches one language tag (a saved value or a `navigator.languages` entry) to an offered
 * locale, or `null`. An exact tag wins; Chinese picks its script by Reborn's rule
 * (`matchUiLocale`), Cantonese prefers `yue` when offered; any other language matches its
 * primary subtag, preferring the bare language (`es` before `es-MX`). The inline head script
 * (`head-script.ts`) follows the same steps.
 */
export const matchClassicLocale = (
  tag: string | null | undefined,
  offered: readonly ClassicLocale[]
): ClassicLocale | null => {
  const normalized = tag?.trim().replaceAll("_", "-").toLowerCase();
  if (!normalized) return null;
  const exact = offered.find((locale) => locale.toLowerCase() === normalized);
  if (exact) return exact;

  const subtags = normalized.split("-");
  const primary = subtags[0] ?? "";
  if (primary === "zh" || primary === "cmn" || primary === "yue") {
    const cantonese = primary === "yue" || subtags[1] === "yue";
    if (cantonese && !subtags.includes("hans") && offered.includes("yue")) return "yue";
    const chinese = matchUiLocale(normalized);
    return chinese !== null && offered.includes(chinese) ? chinese : null;
  }
  if (!/^[a-z]{2,3}$/.test(primary)) return null;
  const sameLanguage = offered.filter((locale) => locale.toLowerCase().split("-")[0] === primary);
  return sameLanguage.find((locale) => locale.toLowerCase() === primary) ?? sameLanguage[0] ?? null;
};

/**
 * The visitor's locale from saved values (the shared locale cookie) then browser languages,
 * then the default. The inline head script makes the same choice before first paint.
 */
export const resolveClassicLocale = (
  savedValues: readonly (string | null | undefined)[],
  browserLanguages: readonly string[] | null | undefined,
  offered: readonly ClassicLocale[]
): ClassicLocale => {
  for (const value of [...savedValues, ...(browserLanguages ?? [])]) {
    const locale = matchClassicLocale(value, offered);
    if (locale) return locale;
  }
  return DEFAULT_CLASSIC_LOCALE;
};
