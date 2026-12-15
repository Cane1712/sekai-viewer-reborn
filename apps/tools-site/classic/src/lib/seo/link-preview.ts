// The tools have no per-item previews, so every page carries the site-wide one.

export const LINK_PREVIEW_SITE_NAME = "Sekai Viewer";
export const LINK_PREVIEW_DESCRIPTION = "Database and tools for Project Sekai Colorful Stage";

export const LINK_PREVIEW_THEME_COLOR = "#298a7b";

export type LinkPreviewUrl = Pick<URL, "origin" | "pathname" | "protocol">;

export type DefaultLinkPreview = {
  /** Origin and path, no query. */
  pageUrl: string;
  imageUrl: string;
};

/**
 * `imagePath` is root-relative with the base path included. Null for a non-http origin.
 */
export const buildDefaultLinkPreview = (
  url: LinkPreviewUrl | null | undefined,
  imagePath: string
): DefaultLinkPreview | null => {
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    return null;
  }

  return {
    pageUrl: `${url.origin}${url.pathname}`,
    imageUrl: new URL(imagePath, url.origin).href
  };
};
