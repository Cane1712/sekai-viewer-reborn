// The classic drawer navigation of the classic site (old.sekai.best), where every page is local.

export type ClassicNavItem = {
  /** Stable id, also the key of the item's label (`shared.nav.<id>`). */
  readonly id: string;
  readonly label: string;
  /** A kit icon name (`mdi:*`); nested children have none. */
  readonly icon?: string;
  /** Absent for an item that only groups its children. */
  readonly href?: string;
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
   * The site's base path (`paths.base`) without a trailing slash, put before every link; an
   * empty string on its own host keeps the links root-relative.
   */
  readonly baseUrl: string;
  /** The page being shown, base path removed, to mark the active item. */
  readonly currentUrl: ClassicNavUrl;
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
  /**
   * Path below the site root; a region route uses `{region}`, the tracker
   * `{trackerRegion}` (the visitor's region when the tracker has it).
   */
  path?: string;
  /** Path prefixes that mark the item active; defaults to `path`. */
  match?: readonly string[];
  /** Paths below which the item is not active, though `match` covers them. */
  exclude?: readonly string[];
  /** Query parameters that must also match for the item to be active. */
  query?: Readonly<Record<string, string | null>>;
  disabled?: boolean;
  children?: readonly ItemSpec[];
};

const missionChild = (kind: ClassicMissionKind, disabled = false): ItemSpec => ({
  id: `mission.${kind}`,
  path: `/missions/{region}?family=${classicMissionFamilies[kind]}`,
  match: ["/missions/"],
  query: { family: classicMissionFamilies[kind] },
  disabled
});

const sections: readonly { id: ClassicNavSectionId; items: readonly ItemSpec[] }[] = [
  {
    id: "community",
    items: [
      { id: "home", icon: "mdi:home", path: "/", match: [] },
      {
        id: "gameNews",
        icon: "mdi:newspaper-variant-outline",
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
        path: "/cards/{region}",
        match: ["/cards/", "/card/"]
      },
      {
        id: "music",
        icon: "mdi:album",
        path: "/musics/{region}",
        match: ["/musics/", "/music/"]
      },
      {
        id: "gacha",
        icon: "mdi:inbox-arrow-down",
        path: "/gachas/{region}",
        match: ["/gachas/", "/gacha/"]
      },
      {
        id: "event",
        icon: "mdi:calendar-text",
        path: "/events/{region}",
        match: ["/events/", "/event/"]
      },
      {
        id: "stamp",
        icon: "mdi:sticker-emoji",
        path: "/stamps/{region}",
        match: ["/stamps/"]
      },
      {
        id: "comic",
        icon: "mdi:image-outline",
        path: "/comics/{region}",
        match: ["/comics/"]
      },
      {
        id: "character",
        icon: "mdi:account-group",
        path: "/characters/{region}",
        match: ["/characters/", "/character/", "/unit/"]
      },
      {
        id: "mysekaiFixture",
        icon: "mdi:home",
        path: "/mysekai/fixtures/{region}",
        match: ["/mysekai/fixtures/", "/mysekai/fixture/"]
      },
      {
        id: "mission",
        icon: "mdi:clipboard-text",
        match: ["/missions/"],
        children: [
          missionChild("title"),
          { id: "mission.livepass", disabled: true },
          missionChild("character"),
          missionChild("normal"),
          missionChild("beginner"),
          {
            id: "mission.story",
            path: "/missions/{region}?family=storyMissions",
            match: ["/missions/"],
            query: { family: "storyMissions" }
          },
          {
            id: "mission.all",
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
        children: [
          {
            id: "honor.bonds",
            path: `/honors/{region}?honor_type=${classicHonorTypes.bonds}`,
            match: ["/honors/"],
            query: { honor_type: classicHonorTypes.bonds }
          },
          {
            id: "honor.others",
            path: "/honors/{region}",
            match: ["/honors/"],
            query: { honor_type: classicHonorTypes.others }
          }
        ]
      },
      // The legacy addresses `/l2d`, `/music_recommend` and `/eventtracker` redirect to these
      // pages and still mark the item. The Live2D story reader sits below `/live2d` but belongs
      // to the story reader.
      {
        id: "live2d",
        icon: "mdi:arrow-all",
        path: "/live2d",
        match: ["/live2d", "/l2d"],
        exclude: ["/live2d/story-reader"]
      },
      { id: "chibi", icon: "mdi:map-marker-account-outline", path: "/chibi" },
      {
        id: "costume",
        icon: "mdi:hanger",
        path: "/costumes/{region}",
        match: ["/costumes/", "/costume/"]
      },
      {
        id: "virtualLive",
        icon: "mdi:television-classic",
        path: "/virtual-lives/{region}",
        match: ["/virtual-lives/", "/virtual-live/"]
      }
    ]
  },
  {
    id: "tools",
    items: [
      { id: "assetViewer", icon: "mdi:file-find-outline", path: "/asset_viewer" },
      { id: "musicMeta", icon: "mdi:playlist-music", path: "/music_meta" },
      {
        id: "musicRecommend",
        icon: "mdi:calculator",
        path: "/music-recommender",
        match: ["/music-recommender", "/music_recommend"]
      },
      { id: "eventCalc", icon: "mdi:calculator", path: "/event_calc" },
      {
        id: "storyReader",
        icon: "mdi:message-processing",
        children: [
          // An entry is marked on its story selector and on its reader's pages. `/storyreader`
          // and below, but not `/storyreader-live2d`.
          {
            id: "storyReader.text",
            path: "/storyreader",
            match: ["/storyreader", "/story-reader"]
          },
          {
            id: "storyReader.live2d",
            path: "/storyreader-live2d",
            match: ["/storyreader-live2d", "/live2d/story-reader"]
          }
        ]
      },
      {
        id: "eventTracker",
        icon: "mdi:chart-timeline-variant",
        path: "/tracker/{trackerRegion}",
        match: ["/tracker", "/eventtracker"]
      },
      {
        id: "eventAnalyzer",
        icon: "mdi:chart-timeline-variant",
        path: "/eventanalyzer"
      }
    ]
  },
  {
    id: "about",
    items: [
      { id: "settings", icon: "mdi:cog", path: "/settings" },
      { id: "support", icon: "mdi:currency-usd-circle", path: "/support" },
      { id: "about", icon: "mdi:information", path: "/about" },
      { id: "updates", icon: "mdi:update", path: "/updates" }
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

/** Joins the base path and a path; an empty base keeps the path root-relative. */
const joinBase = (baseUrl: string, path: string): string => `${trimBase(baseUrl)}${path}`;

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
  const pathname = options.currentUrl.pathname;
  if (spec.id === "home") return pathname === "/";
  const prefixes = spec.match ?? (spec.path ? [spec.path.split("?")[0]] : []);
  return (
    prefixes.some((prefix) => pathMatches(pathname, prefix)) &&
    !(spec.exclude ?? []).some((prefix) => pathMatches(pathname, prefix)) &&
    queryMatches(options.currentUrl, spec.query)
  );
};

const buildItem = (spec: ItemSpec, options: ClassicNavOptions): ClassicNavItem => {
  const children = spec.children?.map((child) => buildItem(child, options));
  const href = spec.path
    ? joinBase(
        options.baseUrl,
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
    active: children ? children.some((child) => child.active) : isActive(spec, options),
    disabled: spec.disabled === true,
    ...(children ? { children } : {})
  };
};

/**
 * Builds the drawer's four sections (Community, Information, Tools, About). Every link is a page
 * of this site, `<baseUrl><path>`.
 */
export const buildClassicNav = (options: ClassicNavOptions): ClassicNavSection[] =>
  sections.map((section) => ({
    id: section.id,
    label: options.t(`shared.nav.section.${section.id}`),
    items: section.items.map((item) => buildItem(item, options))
  }));
