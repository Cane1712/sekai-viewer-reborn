// The classic skin's own strings. English is bundled; translations load on demand as separate
// chunks, so a visitor downloads only their own language. Classic strings stay out of
// packages/i18n-source so Reborn's keys keep resolving from Reborn's dictionaries.
import type { I18nMessages } from "@platform/i18n-runtime";
import { getRouteI18nNamespaces } from "#lib/i18n/route-namespaces.js";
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

/** Classic English by namespace (the file name without `.json`). */
export const classicEnglishByNamespace: Readonly<Record<string, I18nMessages>> = Object.fromEntries(
  Object.entries(englishModules).map(([path, messages]) => [namespaceOf(path), messages])
);

export const classicNamespaces: readonly string[] = Object.keys(classicEnglishByNamespace);

/** Locale folders under `./translations`, known at build time from the file names. */
export const translatedClassicLocales: readonly string[] = [
  ...new Set(Object.keys(translationModules).map((path) => path.split("/")[2]!))
];

/** The languages the classic picker offers; see `listOfferedLocales`. */
export const offeredClassicLocales: readonly ClassicLocale[] =
  listOfferedLocales(translatedClassicLocales);

/**
 * Classic namespaces a page needs beyond the ones named like its Reborn namespaces, by path
 * prefix (base path removed). A page whose classic strings live in a namespace Reborn does not
 * load for that path adds an entry here.
 */
const extraNamespacesByPrefix: readonly (readonly [
  prefix: string,
  namespaces: readonly string[]
])[] = [];

/**
 * The classic namespaces of a path (base path removed): `shared` and `common` everywhere, every
 * Reborn namespace of the path that has a classic file of the same name, then the extras.
 */
export const getClassicRouteNamespaces = (pathname: string): readonly string[] => {
  const extras = extraNamespacesByPrefix
    .filter(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    .flatMap(([, namespaces]) => namespaces);
  const wanted = new Set<string>([
    "shared",
    "common",
    ...getRouteI18nNamespaces(pathname),
    ...extras
  ]);
  return classicNamespaces.filter((namespace) => wanted.has(namespace));
};

/** The bundled English of `namespaces`, later namespaces winning. */
export const getClassicEnglish = (namespaces: readonly string[]): I18nMessages =>
  Object.assign({}, ...namespaces.map((namespace) => classicEnglishByNamespace[namespace] ?? {}));

/**
 * The translated classic strings of `locale` for `namespaces`. A missing file is no error: its
 * keys keep the English. English itself is never loaded, it is bundled.
 */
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
