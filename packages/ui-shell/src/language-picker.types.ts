/** One selectable interface language, in the order the picker lists it. */
export type LanguagePickerOption = {
  /** Locale code, also used as the option's `lang` and shown as secondary text. */
  code: string;
  /** Native language name, the option's main text. */
  name: string;
};

/** Localized text for the picker; it renders no built-in user-facing strings. */
export type LanguagePickerLabels = {
  /** Accessible name of the option list, for example "Interface language". */
  list: string;
  /** Accessible name of the search field. */
  search: string;
  searchPlaceholder: string;
  /** Heading of the current language plus browser suggestions. */
  suggested: string;
  /**
   * Shown under the suggestions while the search is empty: other languages are
   * listed only by searching for their name or a country or region code.
   */
  searchHint: string;
  /** Shown when the search matches no language. */
  noMatch: string;
};

export type LanguagePickerProps = {
  options: readonly LanguagePickerOption[];
  currentLocale: string;
  labels: LanguagePickerLabels;
  /** Codes matching a search query, in list order; called only for a non-empty query. */
  filterLocales: (query: string) => readonly string[];
  /**
   * Codes to suggest for the browser's preferred language tags
   * (`navigator.languages`), most preferred first. The picker drops the current
   * locale and unknown codes, and shows at most three.
   */
  suggestLocales?: (preferredTags: readonly string[]) => readonly string[];
  /** Blocks selection, for example while a language pack loads. */
  disabled?: boolean;
  /**
   * Focuses the search field when the picker mounts. Opt-in so a host that
   * opens the picker for a guided tour does not move focus out of the tour.
   */
  autofocus?: boolean;
  onselect: (code: string) => void;
};
