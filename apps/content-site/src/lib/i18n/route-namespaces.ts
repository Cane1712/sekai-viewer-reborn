import type { I18nNamespace } from "./runtime";

type RouteNamespaces = {
  /** Path prefixes (or, for `exact`, whole paths) the entry covers. */
  readonly paths: readonly string[];
  readonly exact?: boolean;
  /** The page's own namespaces, between the shared ones and `error`. */
  readonly namespaces: readonly I18nNamespace[];
  /** The load data carries `server` message keys that the page translates in the browser. */
  readonly serverMessages?: boolean;
};

// The first matching entry wins.
const routeNamespaces: readonly RouteNamespaces[] = [
  { paths: ["/"], exact: true, namespaces: ["home", "event"], serverMessages: true },
  { paths: ["/card/"], namespaces: ["card", "event"], serverMessages: true },
  { paths: ["/cards/"], namespaces: ["card", "event"] },
  { paths: ["/music/"], namespaces: ["music"], serverMessages: true },
  { paths: ["/musics/"], namespaces: ["music"] },
  { paths: ["/event/"], namespaces: ["event"], serverMessages: true },
  { paths: ["/events/"], namespaces: ["event"] },
  { paths: ["/gacha/"], namespaces: ["gacha"], serverMessages: true },
  { paths: ["/gachas/"], namespaces: ["gacha"] },
  { paths: ["/virtual-live/"], namespaces: ["virtual-live", "music"], serverMessages: true },
  { paths: ["/virtual-lives/"], namespaces: ["virtual-live", "music"] },
  { paths: ["/character/", "/characters/"], namespaces: ["character", "card"] },
  { paths: ["/unit/"], namespaces: ["unit"] },
  { paths: ["/news/"], namespaces: ["home"] },
  { paths: ["/support"], exact: true, namespaces: ["home"] },
  { paths: ["/missions/"], namespaces: ["mission"] },
  { paths: ["/honors/"], namespaces: ["honor"] },
  { paths: ["/mysekai/"], namespaces: ["mysekai"] },
  { paths: ["/stamps/"], namespaces: ["stamp"] },
  { paths: ["/comics/"], namespaces: ["comic"] },
  { paths: ["/costumes/", "/costume/"], namespaces: ["costume"] }
];

const matches = (pathname: string, { paths, exact }: RouteNamespaces): boolean =>
  paths.some((path) => (exact ? pathname === path : pathname.startsWith(path)));

/**
 * The dictionary namespaces a path renders with. It depends on the path only, so the server
 * can write it into the HTML for the inline head script, and the root load reads it on both
 * sides. `error` is always there so `+error.svelte` can resolve its keys on any path.
 */
export const getRouteI18nNamespaces = (pathname: string): readonly I18nNamespace[] => {
  const route = routeNamespaces.find((entry) => matches(pathname, entry));
  return [
    "shared",
    "common",
    ...(route?.namespaces ?? []),
    "error",
    ...(route?.serverMessages ? (["server"] as const) : [])
  ];
};
