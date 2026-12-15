// The classic skin's own strings: English is bundled, translations load on demand as separate
// chunks. They never go into packages/i18n-source, so Reborn's keys keep resolving from Reborn's
// dictionaries. Like Reborn's media lab, every page loads every namespace; the pages are few.
import type { I18nMessages } from "@platform/i18n-runtime";
import { listOfferedLocales, type ClassicLocale } from "./locales";

const englishModules = import.meta.glob<I18nMessages>("./en/*.json", {
  eager: true,
  import: "default"
});
const translationModules = import.meta.glob<I18nMessages>("./translations/*/*.json", {
  import: "default"
});

const namespaceOf = (path: string): string =>
  path.slice(path.lastIndexOf("/") + 1, -".json".length);

export const classicEnglishByNamespace: Readonly<Record<string, I18nMessages>> = Object.fromEntries(
  Object.entries(englishModules).map(([path, messages]) => [namespaceOf(path), messages])
);

export const classicNamespaces: readonly string[] = Object.keys(classicEnglishByNamespace);

/** Locale folders under `./translations`, known at build time from the file names. */
export const translatedClassicLocales: readonly string[] = [
  ...new Set(Object.keys(translationModules).map((path) => path.split("/")[2]!))
];

export const offeredClassicLocales: readonly ClassicLocale[] =
  listOfferedLocales(translatedClassicLocales);

/** All namespaces, `shared` and `common` first. */
export const classicPageNamespaces: readonly string[] = [
  ...["shared", "common"].filter((namespace) => classicNamespaces.includes(namespace)),
  ...classicNamespaces.filter((namespace) => namespace !== "shared" && namespace !== "common")
];

/** Later namespaces win. */
export const getClassicEnglish = (namespaces: readonly string[]): I18nMessages =>
  Object.assign({}, ...namespaces.map((namespace) => classicEnglishByNamespace[namespace] ?? {}));

/** A missing file is no error: its keys keep the English. */
export const loadClassicTranslations = async (
  locale: ClassicLocale,
  namespaces: readonly string[]
): Promise<I18nMessages> => {
  if (locale === "en") return {};
  const files = await Promise.all(
    namespaces.map((namespace) => {
      const load = translationModules[`./translations/${locale}/${namespace}.json`];
      return load ? load().catch(() => ({})) : Promise.resolve({});
    })
  );
  return Object.assign({}, ...files);
};
