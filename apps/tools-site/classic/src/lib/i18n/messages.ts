// The skin's own strings: English is bundled, translations load as separate chunks so a visitor
// downloads only their own language. They stay out of packages/i18n-source so Reborn's keys
// keep resolving from Reborn's dictionaries.
import type { I18nMessages } from "@platform/i18n-runtime";
import { layoutI18nNamespaces } from "#lib/i18n/runtime.js";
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

/** Known at build time from the file names. */
export const translatedClassicLocales: readonly string[] = [
  ...new Set(Object.keys(translationModules).map((path) => path.split("/")[2]!))
];

export const offeredClassicLocales: readonly ClassicLocale[] =
  listOfferedLocales(translatedClassicLocales);

/**
 * Namespaces a page needs beyond the ones named like Reborn's, by path prefix. A page whose
 * strings live in a namespace Reborn does not load adds an entry here.
 */
const extraNamespacesByPrefix: readonly (readonly [
  prefix: string,
  namespaces: readonly string[]
])[] = [
  ["/event_calc", ["event-calc", "team-builder"]],
  ["/music-recommender", ["team-builder"]]
];

/**
 * `shared`, `common`, every Reborn namespace that has a classic file of the same name, and the
 * path's extras. `pathname` has the base path removed.
 */
export const getClassicRouteNamespaces = (pathname: string): readonly string[] => {
  const extras = extraNamespacesByPrefix
    .filter(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    .flatMap(([, namespaces]) => namespaces);
  const wanted = new Set<string>(["shared", "common", ...layoutI18nNamespaces, ...extras]);
  return classicNamespaces.filter((namespace) => wanted.has(namespace));
};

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
