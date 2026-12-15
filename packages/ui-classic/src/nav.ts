// The classic drawer navigation, defined once for every app.

/** The app that serves a navigation target. */
export type ClassicNavApp = "content" | "tools" | "mediaLab";

export type ClassicNavItem = {
  /** Stable id, also the key of the item's label (`shared.nav.<id>`). */
  readonly id: string;
  readonly label: string;
  /** A kit icon name (`mdi:*`); nested children have none. */
  readonly icon?: string;
  /** Absent for an item that only groups its children. */
  readonly href?: string;
  readonly app?: ClassicNavApp;
  /** True when another app serves `href`: the link is a full page load, never preloaded. */
  readonly crossApp?: boolean;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly children?: readonly ClassicNavItem[];
};

export type ClassicNavSectionId = "community" | "information" | "tools" | "about";

export type ClassicNavSection = {
  readonly id: ClassicNavSectionId;
  readonly label: string;
  readonly items: readonly ClassicNavItem[];
};

/** The parts of a URL the active-item check reads; SvelteKit's read-only `page.url` fits. */
export type ClassicNavUrl = {
  readonly pathname: string;
  readonly searchParams: { get: (name: string) => string | null };
};

export type ClassicNavOptions = {
  /** Returns the translated string for a `shared.nav.*` key. */
  readonly t: (key: string) => string;
  /** The visitor's preferred game region, used in every region route. */
  readonly region: string;
  /**
   * Origins (or path prefixes) of the three apps, without a trailing slash. An empty string means
   * "this origin", which is right where one reverse proxy serves the three apps from one
   * hostname and routes by path.
   */
  readonly contentBaseUrl: string;
  readonly toolsBaseUrl: string;
  readonly mediaLabBaseUrl: string;
  /** The page being shown, to mark the active item. */
  readonly currentUrl: ClassicNavUrl;
  /** The app rendering the drawer; only its own items can be active. */
  readonly currentApp: ClassicNavApp;
};

/** Mission kinds in drawer order, mapped to the `family` query of `/missions/<region>`. */
export const classicMissionFamilies = {
  title: "honorMissions",
  character: "characterMissionV2s",
  normal: "normalMissions",
  beginner: "beginnerMissions"
} as const;

export type ClassicMissionKind = keyof typeof classicMissionFamilies;

/** `honor_type` query values of `/honors/<region>` for the drawer's honor pages. */
export const classicHonorTypes = {
  bonds: "bonds",
  others: null
} as const;

/** The regions the event tracker has data for; any other region opens the first. */
const classicTrackerRegions = ["jp", "tw", "en", "kr"] as const;

const trackerRegionFor = (region: string): string => {
  const normalized = region.trim().toLowerCase();
  return (classicTrackerRegions as readonly string[]).includes(normalized)
    ? normalized
    : classicTrackerRegions[0];
};

type ItemSpec = {
  id: string;
  icon?: string;
  app?: ClassicNavApp;
  /**
   * Path below the app root; a region route uses `{region}`, the tracker
   * `{trackerRegion}` (the visitor's region when the tracker has it).
   */
  path?: string;
  /** Path prefixes (of the item's app) that mark the item active; defaults to `path`. */
  match?: readonly string[];
  /** Query parameters that must also match for the item to be active. */
  query?: Readonly<Record<string, string | null>>;
  disabled?: boolean;
  children?: readonly ItemSpec[];
};

const missionChild = (kind: ClassicMissionKind, disabled = false): ItemSpec => ({
  id: `mission.${kind}`,
  app: "content",
  path: `/missions/{region}?family=${classicMissionFamilies[kind]}`,
  match: ["/missions/"],
  query: { family: classicMissionFamilies[kind] },
  disabled
});

const sections: readonly { id: ClassicNavSectionId; items: readonly ItemSpec[] }[] = [
  {
    id: "community",
    items: [
      { id: "home", icon: "mdi:home", app: "content", path: "/", match: [] },
      {
        id: "announcement",
        icon: "mdi:bullhorn",
        app: "content",
        path: "/announcement",
        match: ["/announcement"]
      },
      {
        id: "gameNews",
        icon: "mdi:newspaper-variant-outline",
        app: "content",
        path: "/news/{region}",
        match: ["/news/"]
      }
    ]
  },
  {
    id: "information",
    items: [
      {
        id: "card",
        icon: "mdi:aspect-ratio",
        app: "content",
        path: "/cards/{region}",
        match: ["/cards/", "/card/"]
      },
      {
        id: "music",
        icon: "mdi:album",
        app: "content",
        path: "/musics/{region}",
        match: ["/musics/", "/music/"]
      },
      {
        id: "gacha",
        icon: "mdi:inbox-arrow-down",
        app: "content",
        path: "/gachas/{region}",
        match: ["/gachas/", "/gacha/"]
      },
      {
        id: "event",
        icon: "mdi:calendar-text",
        app: "content",
        path: "/events/{region}",
        match: ["/events/", "/event/"]
      },
      {
        id: "stamp",
        icon: "mdi:sticker-emoji",
        app: "content",
        path: "/stamps/{region}",
        match: ["/stamps/"]
      },
      {
        id: "comic",
        icon: "mdi:image-outline",
        app: "content",
        path: "/comics/{region}",
        match: ["/comics/"]
      },
      {
        id: "character",
        icon: "mdi:account-group",
        app: "content",
        path: "/characters/{region}",
        match: ["/characters/", "/character/", "/unit/"]
      },
      {
        id: "mysekaiFixture",
        icon: "mdi:home",
        app: "content",
        path: "/mysekai/fixtures/{region}",
        match: ["/mysekai/fixtures/", "/mysekai/fixture/"]
      },
      {
        id: "mission",
        icon: "mdi:clipboard-text",
        match: ["/missions/"],
        app: "content",
        children: [
          missionChild("title"),
          { id: "mission.livepass", disabled: true },
          missionChild("character"),
          missionChild("normal"),
          missionChild("beginner"),
          {
            id: "mission.story",
            app: "content",
            path: "/missions/{region}?family=storyMissions",
            match: ["/missions/"],
            query: { family: "storyMissions" }
          },
          {
            id: "mission.all",
            app: "content",
            path: "/missions/{region}?family=all",
            match: ["/missions/"],
            query: { family: "all" }
          }
        ]
      },
      {
        id: "honor",
        icon: "mdi:dns",
        match: ["/honors/"],
        app: "content",
        children: [
          {
            id: "honor.bonds",
            app: "content",
            path: `/honors/{region}?honor_type=${classicHonorTypes.bonds}`,
            match: ["/honors/"],
            query: { honor_type: classicHonorTypes.bonds }
          },
          {
            id: "honor.others",
            app: "content",
            path: "/honors/{region}",
            match: ["/honors/"],
            query: { honor_type: classicHonorTypes.others }
          }
        ]
      },
      // The legacy addresses `/l2d`, `/music_recommend` and `/eventtracker` redirect to these
      // pages and still mark the item.
      {
        id: "live2d",
        icon: "mdi:arrow-all",
        app: "mediaLab",
        path: "/live2d",
        match: ["/live2d", "/l2d"]
      },
      { id: "chibi", icon: "mdi:map-marker-account-outline", app: "mediaLab", path: "/chibi" },
      {
        id: "costume",
        icon: "mdi:hanger",
        app: "content",
        path: "/costumes/{region}",
        match: ["/costumes/", "/costume/"]
      },
      {
        id: "virtualLive",
        icon: "mdi:television-classic",
        app: "content",
        path: "/virtual-lives/{region}",
        match: ["/virtual-lives/", "/virtual-live/"]
      }
    ]
  },
  {
    id: "tools",
    items: [
      { id: "assetViewer", icon: "mdi:file-find-outline", app: "content", path: "/asset_viewer" },
      { id: "musicMeta", icon: "mdi:playlist-music", app: "content", path: "/music_meta" },
      {
        id: "musicRecommend",
        icon: "mdi:calculator",
        app: "tools",
        path: "/music-recommender",
        match: ["/music-recommender", "/music_recommend"]
      },
      { id: "eventCalc", icon: "mdi:calculator", app: "tools", path: "/event_calc" },
      {
        id: "storyReader",
        icon: "mdi:message-processing",
        app: "mediaLab",
        children: [
          // `/storyreader` and below, but not `/storyreader-live2d`.
          { id: "storyReader.text", app: "mediaLab", path: "/storyreader" },
          { id: "storyReader.live2d", app: "mediaLab", path: "/storyreader-live2d" }
        ]
      },
      {
        id: "eventTracker",
        icon: "mdi:chart-timeline-variant",
        app: "tools",
        path: "/tracker/{trackerRegion}",
        match: ["/tracker", "/eventtracker"]
      },
      {
        id: "eventAnalyzer",
        icon: "mdi:chart-timeline-variant",
        app: "tools",
        path: "/eventanalyzer"
      }
    ]
  },
  {
    id: "about",
    items: [
      { id: "settings", icon: "mdi:cog", app: "content", path: "/settings" },
      { id: "support", icon: "mdi:currency-usd-circle", app: "content", path: "/support" },
      { id: "about", icon: "mdi:information", app: "content", path: "/about" },
      { id: "updates", icon: "mdi:update", app: "content", path: "/updates" }
    ]
  }
];

/** Every `shared.nav.*` key the drawer reads, for i18n checks and tests. */
export const classicNavLabelKeys: readonly string[] = [
  ...sections.map((section) => `shared.nav.section.${section.id}`),
  ...sections.flatMap((section) =>
    section.items.flatMap((item) => [
      `shared.nav.${item.id}`,
      ...(item.children ?? []).map((child) => `shared.nav.${child.id}`)
    ])
  ),
  "shared.nav.drawerTitle"
];

const trimBase = (value: string): string => value.trim().replace(/\/+$/, "");

/** Joins an app base URL and a path; an empty base keeps the path root-relative. */
const joinAppUrl = (baseUrl: string, path: string): string => `${trimBase(baseUrl)}${path}`;

const pathMatches = (pathname: string, prefix: string): boolean => {
  if (prefix.endsWith("/")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
};

const queryMatches = (
  url: ClassicNavUrl,
  query: Readonly<Record<string, string | null>> | undefined
): boolean =>
  query === undefined ||
  Object.entries(query).every(([name, value]) =>
    value === null ? !url.searchParams.get(name) : url.searchParams.get(name) === value
  );

const isActive = (spec: ItemSpec, options: ClassicNavOptions): boolean => {
  if (spec.app !== options.currentApp) return false;
  const pathname = options.currentUrl.pathname;
  if (spec.id === "home") return pathname === "/";
  const prefixes = spec.match ?? (spec.path ? [spec.path.split("?")[0]] : []);
  return (
    prefixes.some((prefix) => pathMatches(pathname, prefix)) &&
    queryMatches(options.currentUrl, spec.query)
  );
};

const baseUrlFor = (app: ClassicNavApp, options: ClassicNavOptions): string =>
  app === "tools"
    ? options.toolsBaseUrl
    : app === "mediaLab"
      ? options.mediaLabBaseUrl
      : options.contentBaseUrl;

const buildItem = (spec: ItemSpec, options: ClassicNavOptions): ClassicNavItem => {
  const children = spec.children?.map((child) => buildItem(child, options));
  const href =
    spec.path && spec.app
      ? joinAppUrl(
          baseUrlFor(spec.app, options),
          spec.path
            .replace("{region}", encodeURIComponent(options.region))
            .replace("{trackerRegion}", trackerRegionFor(options.region))
        )
      : undefined;
  return {
    id: spec.id,
    label: options.t(`shared.nav.${spec.id}`),
    ...(spec.icon ? { icon: spec.icon } : {}),
    ...(href ? { href } : {}),
    ...(spec.app ? { app: spec.app } : {}),
    ...(href && spec.app !== options.currentApp ? { crossApp: true } : {}),
    active: children ? children.some((child) => child.active) : isActive(spec, options),
    disabled: spec.disabled === true,
    ...(children ? { children } : {})
  };
};

/**
 * Builds the drawer's four sections (Community, Information, Tools, About). Links to another app
 * are full same-window navigations to `<baseUrl><path>`.
 */
export const buildClassicNav = (options: ClassicNavOptions): ClassicNavSection[] =>
  sections.map((section) => ({
    id: section.id,
    label: options.t(`shared.nav.section.${section.id}`),
    items: section.items.map((item) => buildItem(item, options))
  }));
