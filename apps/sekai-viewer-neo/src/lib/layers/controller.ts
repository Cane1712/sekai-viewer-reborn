import { navigate } from "#lib/navigate.js";
import { page } from "$app/state";
import { viewHref } from "#lib/prefs/view-url.js";
import {
  contentLayerFor,
  readLayerStack,
  stackAfterLoad,
  stackOnRegion,
  stackWithLayer,
  stepsBackTo,
  type LayerEntry,
  type LayerId
} from "./layers.js";
import type { GalleryState } from "./gallery-state.js";
import type { NewsFrameState } from "#lib/news/news-frame.js";
import type { ShareState } from "#lib/share/share-state.js";
import type { Region } from "@platform/sekai-domain";
import type { AccountAddKind } from "#lib/local/local-data.js";

let nextKey = 0;
const newKey = (id: string): string => `${id}-${Date.now()}-${nextKey++}`;

/** The open layers of the current history entry, bottom first. */
export const currentLayers = (): LayerEntry[] => readLayerStack(page.state);

/**
 * The URL of the page under the layers. A content layer puts its own URL in the address bar,
 * so `page.url` is the layer's while one is open, and a shallow change of the page's own query
 * leaves `page.url` behind: everything about the page uses this instead.
 */
export const pageUrl = (): URL => new URL(page.state.base ?? page.url.href, page.url.href);

const show = (stack: readonly LayerEntry[], next: LayerEntry[]): void => {
  if (next.length < stack.length) {
    history.go(-(stack.length - next.length));
    return;
  }
  const top = next.findLast((entry) => entry.href !== undefined);
  // The page's own URL goes with every entry: `page.url` may be behind it (a shallow change).
  const base = pageUrl().href;
  navigate(top?.href ?? base, { state: { layers: next, base }, shallow: true, persistState: true });
};

/** Opens `id` on top: a new history entry, so Back closes it. */
export const openLayer = (id: LayerId): void => {
  const stack = currentLayers();
  const next = stackWithLayer(stack, id, newKey(id));
  if (next !== null) show(stack, next);
};

/** Opens the gallery viewer on top, showing `gallery`'s image at its `index`. */
export const openGallery = (gallery: GalleryState): void => {
  const stack = currentLayers();
  show(stack, [...stack, { id: "gallery", key: newKey("gallery"), gallery }]);
};

/** Opens the share sheet on top, for `share`'s link. */
export const openShare = (share: ShareState): void => {
  const stack = currentLayers();
  const base = stack.at(-1)?.id === "share" ? stack.slice(0, -1) : stack;
  show(stack, [...base, { id: "share", key: newKey("share"), share }]);
};

/** Opens game notice `news` in the news layer on top; another notice on top gives way to it. */
export const openNews = (news: NewsFrameState): void => {
  const stack = currentLayers();
  const base = stack.at(-1)?.id === "news" ? stack.slice(0, -1) : stack;
  show(stack, [...base, { id: "news", key: newKey("news"), news }]);
};

/** Opens the sheet that asks whether to add `region` to My servers, after `addKind`. */
export const openAddServer = (region: Region, addKind: AccountAddKind): void => {
  const stack = currentLayers();
  if (stack.some((entry) => entry.id === "addServer")) return;
  show(stack, [...stack, { id: "addServer", key: newKey("addServer"), region, addKind }]);
};

/** Opens the owned sheet of card `cardId` on `region`: add it with its copy, or change it. */
export const openOwnCard = (region: Region, cardId: number): void => {
  const stack = currentLayers();
  const base = stack.at(-1)?.id === "ownCard" ? stack.slice(0, -1) : stack;
  show(stack, [...base, { id: "ownCard", key: newKey("ownCard"), region, cardId }]);
};

/**
 * A server switch while content layers are open: each of them shows the same item on server
 * `to` instead of `from`, in place (no new history entry), and the address bar follows. The
 * page under them follows once they close (the root layout). False when none named `from`.
 */
export const moveLayersToRegion = (from: Region, to: Region): boolean => {
  const stack = currentLayers();
  const next = stackOnRegion(stack, from, to);
  if (next.every((entry, index) => entry.href === stack[index]?.href)) return false;
  const top = next.findLast((entry) => entry.href !== undefined);
  navigate(top?.href ?? pageUrl().href, {
    state: { ...page.state, layers: next },
    shallow: true,
    replace: true,
    persistState: true
  });
  return true;
};

/**
 * Opens the content layer of `href` on top (a card, an event…). Returns false when `href` is
 * not a content layer's, so the caller can navigate instead.
 */
export const openHref = (href: string): boolean => {
  const url = new URL(href, page.url.href);
  if (url.origin !== page.url.origin) return false;
  const id = contentLayerFor(url.pathname);
  if (id === null) return false;
  // The visitor's server and spoiler setting go in the URL where the page reads them.
  const path = viewHref(`${url.pathname}${url.search}`);
  const stack = currentLayers();
  const next = stackWithLayer(stack, id, newKey(id), path);
  if (next !== null) show(stack, next);
  return true;
};

/**
 * Changes the URL of the top content layer in place (a tab, a difficulty): no new history
 * entry, and the layer keeps its content.
 */
export const replaceTopHref = (href: string): void => {
  const stack = currentLayers();
  const top = stack.at(-1);
  if (top?.href === undefined) return;
  const url = new URL(href, page.url.href);
  const path = `${url.pathname}${url.search}`;
  const next = [...stack.slice(0, -1), { ...top, href: path }];
  navigate(path, {
    state: { ...page.state, layers: next },
    shallow: true,
    replace: true,
    persistState: true
  });
};

/** Closes layers until `depth` remain (0: all), by stepping back through history. */
export const closeLayersTo = (depth: number): void => {
  const steps = stepsBackTo(currentLayers(), depth);
  if (steps > 0) history.go(-steps);
};

/** Closes the top layer. */
export const closeTopLayer = (): void => closeLayersTo(currentLayers().length - 1);

/**
 * Closes the top layer, then runs `after` once the history step has landed, so a layer `after`
 * opens (the add-server sheet) stacks on what was under it.
 */
export const closeTopLayerThen = (after: () => void): void => {
  if (currentLayers().length === 0) {
    after();
    return;
  }
  addEventListener("popstate", () => setTimeout(after, 0), { once: true });
  closeTopLayer();
};

/**
 * On a fresh page load the page renders the address bar's URL, which a restored stack may still
 * show as a layer: drop that layer and the ones under it.
 */
export const settleLayersAfterLoad = (): void => {
  const stack = currentLayers();
  if (stack.length === 0) return;
  const kept = stackAfterLoad(stack);
  if (kept.length === stack.length) return;
  navigate(page.url.href, {
    state: kept.length > 0 ? { layers: kept } : {},
    shallow: true,
    replace: true
  });
};
