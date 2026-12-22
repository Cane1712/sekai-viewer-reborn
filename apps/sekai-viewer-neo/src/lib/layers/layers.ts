// Layers stack over the page (DESIGN.md › Layers). The stack lives in the history entry's state
// (SvelteKit shallow routing), so Back closes the top layer and a reload keeps the stack.
// Content layers (a card, an event…) have their own URL: it shows in the address bar while the
// layer is on top, and visiting it directly renders the same content as a full page.
import { isRegion, type Region } from "@platform/sekai-domain";
import { isNewsFrameState, type NewsFrameState } from "#lib/news/news-frame.js";
import { isShareState, type ShareState } from "#lib/share/share-state.js";
import { isGalleryState, type GalleryState } from "./gallery-state.js";
import { isAccountAddKind, type AccountAddKind } from "#lib/local/local-data.js";

/** Every layer the site can open, with how it is presented and the key of its title. */
export const layerRegistry = {
  settings: { presentation: "full", titleKey: "settings.title" },
  shortcuts: { presentation: "sheet", titleKey: "shortcuts.title" },
  card: { presentation: "sheet", titleKey: "layer.card" },
  event: { presentation: "sheet", titleKey: "layer.event" },
  song: { presentation: "sheet", titleKey: "layer.song" },
  gacha: { presentation: "sheet", titleKey: "layer.gacha" },
  gachaPool: { presentation: "sheet", titleKey: "layer.gachaPool" },
  virtualLive: { presentation: "sheet", titleKey: "layer.virtualLive" },
  mysekaiMaterial: { presentation: "sheet", titleKey: "layer.mysekaiMaterial" },
  mysekaiFixture: { presentation: "sheet", titleKey: "layer.mysekaiFixture" },
  costume: { presentation: "sheet", titleKey: "layer.costume" },
  unit: { presentation: "sheet", titleKey: "layer.unit" },
  import: { presentation: "sheet", titleKey: "layer.import" },
  oshi: { presentation: "sheet", titleKey: "layer.oshi" },
  welcome: { presentation: "sheet", titleKey: "layer.welcome" },
  addServer: { presentation: "sheet", titleKey: "layer.servers" },
  supporter: { presentation: "sheet", titleKey: "support.mine" },
  ownCard: { presentation: "sheet", titleKey: "card.owned" },
  player: { presentation: "sheet", titleKey: "player.title" },
  reader: { presentation: "full", titleKey: "layer.reader" },
  model: { presentation: "full", titleKey: "layer.model" },
  gallery: { presentation: "viewer", titleKey: "gallery.title" },
  share: { presentation: "sheet", titleKey: "share.title" },
  news: { presentation: "sheet", titleKey: "layer.news" }
} as const satisfies Record<string, { presentation: LayerPresentation; titleKey: string }>;

/**
 * The content layers and the paths of their pages, most specific first. A content layer is
 * opened by its URL (`openHref`); the same URL visited directly is a full page.
 */
const contentPaths: readonly (readonly [RegExp, LayerId])[] = [
  [/^\/card\/[a-z]{2}\/\d+\/?$/, "card"],
  [/^\/event\/[a-z]{2}\/\d+\/?$/, "event"],
  [/^\/music\/[a-z]{2}\/\d+\/?$/, "song"],
  [/^\/gacha\/[a-z]{2}\/\d+\/pool\/?$/, "gachaPool"],
  [/^\/gacha\/[a-z]{2}\/\d+\/?$/, "gacha"],
  [/^\/live\/[a-z]{2}\/\d+\/?$/, "virtualLive"],
  [/^\/mysekai\/material\/[a-z]{2}\/\d+\/?$/, "mysekaiMaterial"],
  [/^\/mysekai\/fixture\/[a-z]{2}\/\d+\/?$/, "mysekaiFixture"],
  [/^\/costume\/[a-z]{2}\/\d+\/?$/, "costume"],
  [/^\/unit\/[a-z]{2}\/[a-z_]+\/?$/, "unit"],
  [/^\/story\/[a-z]{2}\/[a-z]+\/[\w-]+\/?$/, "reader"],
  [/^\/model\/[\w-]+\/?$/, "model"],
  [/^\/player\/?$/, "player"]
];

/**
 * The key of the name a layer shows (its header, the page-change panel): a Virtual Live's MC
 * part (`/story/<region>/live/…`) is named Virtual Live, not Story.
 */
export const layerTitleKey = (id: LayerId, pathname?: string): string =>
  id === "reader" && pathname !== undefined && /^\/story\/[a-z]{2}\/live\//.test(pathname)
    ? layerRegistry.virtualLive.titleKey
    : layerRegistry[id].titleKey;

/** The content layer a path opens, or null for any other path. */
export const contentLayerFor = (pathname: string): LayerId | null =>
  contentPaths.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;

/**
 * `sheet`: a bottom sheet on phones, a side panel on desktops; the page stays in view.
 * `full`: the whole screen on phones, the content area on desktops.
 * `viewer`: the whole window on every screen, over a dark scrim (the gallery's image viewer).
 */
export type LayerPresentation = "sheet" | "full" | "viewer";
export type LayerId = keyof typeof layerRegistry;

export type LayerEntry = {
  readonly id: LayerId;
  /** Unique per opening, so the same layer opened twice animates as two. */
  readonly key: string;
  /** A content layer's URL (path and query, same origin). */
  readonly href?: string;
  /** The gallery viewer's images (the `gallery` layer only). */
  readonly gallery?: GalleryState;
  /** What the share sheet shares (the `share` layer only). */
  readonly share?: ShareState;
  /** The game notice the news layer frames (the `news` layer only). */
  readonly news?: NewsFrameState;
  /** The server the add-server sheet asks about, or the owned sheet's card is on. */
  readonly region?: Region;
  /** The card the owned sheet adds or changes (the `ownCard` layer only). */
  readonly cardId?: number;
  /** What the visitor just marked on that server (the `addServer` layer only). */
  readonly addKind?: AccountAddKind;
};

export const isLayerId = (value: unknown): value is LayerId =>
  typeof value === "string" && Object.hasOwn(layerRegistry, value);

/** The stack from a history state, dropping anything this release does not know. */
export const readLayerStack = (state: App.PageState | undefined): LayerEntry[] =>
  (state?.layers ?? []).filter(
    (entry): entry is LayerEntry =>
      typeof entry === "object" &&
      entry !== null &&
      isLayerId(entry.id) &&
      typeof entry.key === "string" &&
      (entry.href === undefined || typeof entry.href === "string") &&
      (entry.id === "gallery") === isGalleryState(entry.gallery) &&
      (entry.id === "share") === isShareState(entry.share) &&
      (entry.id === "news") === isNewsFrameState(entry.news) &&
      (entry.id === "addServer" || entry.id === "ownCard") === isRegion(entry.region) &&
      (entry.id === "ownCard") ===
        (Number.isSafeInteger(entry.cardId) && (entry.cardId ?? 0) > 0) &&
      (entry.addKind === undefined || isAccountAddKind(entry.addKind))
  );

/**
 * The stack after opening `id`. A layer already open comes back to the top instead of being
 * stacked twice: everything above it closes. `null`: it is the top layer already.
 */
export const stackWithLayer = (
  stack: readonly LayerEntry[],
  id: LayerId,
  key: string,
  href?: string
): LayerEntry[] | null => {
  // Content layers are the same layer when their URL is; others when their ID is.
  const index = stack.findIndex((entry) =>
    href === undefined ? entry.id === id && entry.href === undefined : entry.href === href
  );
  if (index === stack.length - 1 && index >= 0) return null;
  if (index >= 0) return stack.slice(0, index + 1);
  return [...stack, href === undefined ? { id, key } : { id, key, href }];
};

/**
 * The stack a freshly loaded page keeps from its restored history state. The page renders the
 * URL in the address bar, which is the last content layer's: that layer and the ones under it
 * are the page itself now, so only the layers above it stay.
 */
export const stackAfterLoad = (stack: readonly LayerEntry[]): LayerEntry[] => {
  const lastContent = stack.findLastIndex((entry) => entry.href !== undefined);
  return stack.slice(lastContent + 1);
};

/** How many history steps back reach the stack with only the first `depth` layers. */
export const stepsBackTo = (stack: readonly LayerEntry[], depth: number): number =>
  Math.max(0, stack.length - Math.max(0, depth));

/**
 * `href` (a content layer's path and query) with its server segment `from` changed to `to`:
 * `/card/tw/1` → `/card/en/1`. A path naming another server, or none, comes back unchanged.
 */
export const hrefOnRegion = (href: string, from: Region, to: Region): string => {
  const url = new URL(href, "http://x");
  const parts = url.pathname.split("/");
  const index = parts.findIndex((part) => isRegion(part));
  if (index < 0 || parts[index] !== from) return href;
  parts[index] = to;
  return `${parts.join("/")}${url.search}${url.hash}`;
};

/** The stack with every content layer moved from server `from` to `to` (same key: the layer
 * stays open and loads the other server's data). */
export const stackOnRegion = (
  stack: readonly LayerEntry[],
  from: Region,
  to: Region
): LayerEntry[] =>
  stack.map((entry) =>
    entry.href === undefined ? entry : { ...entry, href: hrefOnRegion(entry.href, from, to) }
  );
