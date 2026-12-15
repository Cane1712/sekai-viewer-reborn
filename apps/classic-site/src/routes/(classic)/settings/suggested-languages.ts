// Reborn's `suggestUiLocales` knows only Reborn's languages, so the skin's own list is matched
// here.
import { matchClassicLocale, type ClassicLocale } from "#classic/i18n/locales.js";

/** Up to three offered locales from the browser's language tags, without the current one. */
export const suggestedLanguages = (
  preferredTags: readonly string[],
  current: ClassicLocale,
  offered: readonly ClassicLocale[]
): ClassicLocale[] => {
  const found: ClassicLocale[] = [];
  for (const tag of preferredTags) {
    const locale = matchClassicLocale(tag, offered);
    if (locale && locale !== current && !found.includes(locale)) found.push(locale);
    if (found.length === 3) break;
  }
  return found;
};

/** The picker's options with the suggested ones moved to the top, in suggestion order. */
export const orderLanguageOptions = <Option extends { value: string }>(
  options: readonly Option[],
  suggested: readonly string[]
): Option[] => {
  const first = suggested
    .map((value) => options.find((option) => option.value === value))
    .filter((option): option is Option => option !== undefined);
  return [...first, ...options.filter((option) => !suggested.includes(option.value))];
};
