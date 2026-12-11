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
};

export type LanguagePickerProps = {
  options: readonly LanguagePickerOption[];
  currentLocale: string;
  labels: LanguagePickerLabels;
  /** Blocks selection, for example while a language pack loads. */
  disabled?: boolean;
  /**
   * Focuses the current option when the picker mounts. Opt-in so a host that
   * opens the picker for a guided tour does not move focus out of the tour.
   */
  autofocus?: boolean;
  onselect: (code: string) => void;
};
