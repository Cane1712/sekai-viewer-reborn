// `t` (lookup) and `tf` (ICU formatting) follow the language the visitor picks without a reload.
import type { I18nFormatter, I18nMessages, I18nTranslator } from "@platform/i18n-runtime";
import { createContext } from "svelte";
import type { ClassicLocale } from "./locales";
import { createClassicFormatter, createClassicTranslator } from "./runtime";

export type ClassicText = {
  /** The language of the shown text; English until the visitor's language is active. */
  readonly locale: ClassicLocale;
  readonly t: I18nTranslator;
  readonly tf: I18nFormatter;
};

export type ClassicTextSource = () => {
  readonly uiLocale: ClassicLocale;
  readonly i18nMessages: I18nMessages;
};

const [getContext, setContext] = createContext<ClassicText>();

export const createClassicText = (source: ClassicTextSource): ClassicText => {
  const t = $derived(createClassicTranslator(source().i18nMessages));
  const tf = $derived(createClassicFormatter(source().uiLocale, t));
  return {
    get locale() {
      return source().uiLocale;
    },
    get t() {
      return t;
    },
    get tf() {
      return tf;
    }
  };
};

/** Root layout only: provides the text every page and component reads. */
export const setClassicText = (source: ClassicTextSource): ClassicText =>
  setContext(createClassicText(source));

/** The UI text of the page; call during component setup, below the root layout. */
export const getClassicText = (): ClassicText => getContext();
