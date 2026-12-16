// The classic skin's own strings. English is bundled; translations load on demand as separate
// chunks, so a visitor downloads only their own language. Classic strings stay out of
// packages/i18n-source so Reborn's keys keep resolving from Reborn's dictionaries.
import {
  announceLateI18nMessages,
  I18N_PENDING_TIMEOUT_MS,
  type I18nMessages
} from "@platform/i18n-runtime";
import { getRouteI18nNamespaces } from "#content/lib/i18n/route-namespaces.js";
import { mediaLabI18nNamespaces } from "#media-lab/lib/i18n/runtime.js";
import { layoutI18nNamespaces as toolsI18nNamespaces } from "#tools/lib/i18n/runtime.js";
import { rebornAppOf, type RebornApp } from "../reborn-apps";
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
 * The Reborn namespaces of a path (base path removed), of the Reborn app the page comes from.
 * Content's pages load per route; the tools and media lab pages, like their Reborn apps, load
 * all of their app's namespaces.
 */
export const getRebornRouteNamespaces = (
  pathname: string,
  app: RebornApp = rebornAppOf(pathname)
): readonly string[] => {
  if (app === "tools") return toolsI18nNamespaces;
  if (app === "mediaLab") return mediaLabI18nNamespaces;
  return getRouteI18nNamespaces(pathname);
};

/**
 * Classic namespaces a page needs beyond the ones named like its Reborn namespaces, by path
 * prefix (base path removed). A page whose classic strings live in a namespace Reborn does not
 * load for that path adds an entry here.
 */
const extraNamespacesByPrefix: readonly (readonly [
  prefix: string,
  namespaces: readonly string[]
])[] = [
  ["/event_calc", ["event-calc", "team-builder"]],
  ["/music-recommender", ["team-builder"]]
];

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
    ...getRebornRouteNamespaces(pathname),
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
  const files = await announceLateArrival(
    Promise.all(
      namespaces.map((namespace) => {
        const load = translationModules[`./translations/${locale}/${namespace}.json`];
        return load ? load().catch(() => ({})) : Promise.resolve({});
      })
    )
  );
  return Object.assign({}, ...files);
};

/** How long after the request a late translation may still switch the page to it. */
export const CLASSIC_TRANSLATION_DOWNLOAD_LIMIT_MS = 15_000;

/**
 * Passes `loading` through. When it resolves after the first-paint budget (the page fell back
 * to English) but within `CLASSIC_TRANSLATION_DOWNLOAD_LIMIT_MS`, it announces the late
 * arrival, as the remote loader does for a Reborn dictionary, so the layout loads again and
 * reads the now cached chunk.
 */
export const announceLateArrival = <T>(
  loading: Promise<T>,
  deadlineMs = I18N_PENDING_TIMEOUT_MS,
  limitMs = CLASSIC_TRANSLATION_DOWNLOAD_LIMIT_MS
): Promise<T> => {
  let missedDeadline = false;
  let expired = false;
  const deadline = setTimeout(() => {
    missedDeadline = true;
  }, deadlineMs);
  const limit = setTimeout(() => {
    expired = true;
  }, limitMs);
  const settle = (): void => {
    clearTimeout(deadline);
    clearTimeout(limit);
  };
  loading.then(() => {
    settle();
    if (missedDeadline && !expired) announceLateI18nMessages();
  }, settle);
  return loading;
};
