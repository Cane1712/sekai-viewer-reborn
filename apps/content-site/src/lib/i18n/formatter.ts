import {
  createI18nFormatter as createSharedI18nFormatter,
  type I18nFormatter
} from "@platform/i18n-runtime";
import { localSourceMessagesByNamespace } from "./source-messages";

export type ContentSiteFormatter = I18nFormatter;

// Every English source message in one map, used only as fallback text; where two
// namespaces share a key, the later namespace wins.
const englishSourceMessages: Record<string, string> = Object.assign(
  {},
  ...Object.values(localSourceMessagesByNamespace)
);

/**
 * Looks a key up through `translate` and formats ICU plurals and `{name}` values for the
 * locale. A translation that cannot be formatted falls back to the bundled English source.
 */
export const createI18nFormatter = (
  locale: string,
  translate: (key: string, fallback?: string) => string
): ContentSiteFormatter => createSharedI18nFormatter(locale, translate, englishSourceMessages);
