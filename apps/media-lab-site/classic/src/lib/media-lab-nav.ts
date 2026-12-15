// The kit's drawer names the media lab pages by the original viewer's paths; most of them sit at
// Reborn's paths here, so this rewrites the media lab items of a built drawer for this build.
import type { ClassicNavItem, ClassicNavSection } from "@platform/ui-classic";
import { withBase } from "./paths";

type MediaLabItem = {
  /** Without the base path. */
  readonly path: string;
  /** Takes a pathname with the base path removed. */
  readonly matches: (pathname: string) => boolean;
};

const under = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const isPlayerReader = (pathname: string): boolean => under(pathname, "/live2d/story-reader");

/** By the kit's item id. */
export const mediaLabNavItems: Readonly<Record<string, MediaLabItem>> = {
  live2d: {
    path: "/live2d",
    matches: (pathname) => under(pathname, "/live2d") && !isPlayerReader(pathname)
  },
  chibi: { path: "/chibi", matches: (pathname) => under(pathname, "/chibi") },
  // An entry is marked on its story selector and on its reader's pages.
  "storyReader.text": {
    path: "/storyreader",
    matches: (pathname) => under(pathname, "/storyreader") || under(pathname, "/story-reader")
  },
  "storyReader.live2d": {
    path: "/storyreader-live2d",
    matches: (pathname) => under(pathname, "/storyreader-live2d") || isPlayerReader(pathname)
  }
};

const rewriteItem = (item: ClassicNavItem, pathname: string, basePath: string): ClassicNavItem => {
  const children = item.children?.map((child) => rewriteItem(child, pathname, basePath));
  const known = item.app === "mediaLab" ? mediaLabNavItems[item.id] : undefined;
  if (children) {
    return { ...item, children, active: children.some((child) => child.active) };
  }
  if (!known) return item;
  return {
    ...item,
    href: withBase(known.path, basePath),
    crossApp: false,
    active: known.matches(pathname)
  };
};

/**
 * `nav` with the media lab items linking this build's pages under `basePath` and marked active
 * for `pathname` (base path removed). Items of the other sites are left as built.
 */
export const withMediaLabPages = (
  nav: readonly ClassicNavSection[],
  pathname: string,
  basePath: string
): ClassicNavSection[] =>
  nav.map((section) => ({
    ...section,
    items: section.items.map((item) => rewriteItem(item, pathname, basePath))
  }));
