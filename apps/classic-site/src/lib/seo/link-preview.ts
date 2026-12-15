// The site-wide link preview: site name as the title, one line of description and the thumbnail
// as a large image card. Detail pages with a per-item preview (`discord-embed.ts`) replace it.

import type { DiscordEmbedSeo } from "./discord-embed.js";

export const LINK_PREVIEW_SITE_NAME = "Sekai Viewer";
export const LINK_PREVIEW_DESCRIPTION = "Database and tools for Project Sekai Colorful Stage";

/** Root-relative path of the preview image in this app's `static/` directory. */
export const LINK_PREVIEW_IMAGE_PATH = "/images/thumbnail.jpg";

/** The parts of the page URL the preview needs (SvelteKit's `page.url` is a read-only URL). */
export type LinkPreviewUrl = Pick<URL, "origin" | "pathname" | "protocol">;

export type DefaultLinkPreview = {
  /** Absolute URL of the page (origin and path, no query), for `og:url`. */
  pageUrl: string;
  /** Absolute URL of the preview image on the same origin, for `og:image`. */
  imageUrl: string;
};

/**
 * Build the absolute URLs of the default preview from the request URL. The origin is the one
 * SvelteKit reports (adapter-node takes it from `ORIGIN` or the forwarded host), the same
 * origin the per-item previews use. Returns null for a non-http origin.
 */
export const buildDefaultLinkPreview = (
  url: LinkPreviewUrl | null | undefined,
  imagePath: string = LINK_PREVIEW_IMAGE_PATH
): DefaultLinkPreview | null => {
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    return null;
  }

  const pageUrl = `${url.origin}${url.pathname}`;
  // Resolved against the page, not the origin: during server rendering `asset()` returns a path
  // relative to the page (`../images/thumbnail.jpg`), and the base path lives in the page URL.
  return { pageUrl, imageUrl: new URL(imagePath, pageUrl).href };
};

/**
 * Read the per-item preview a detail page's server load put in `data.seo`, or null when the
 * page has none. The root layout reads it from `page.data` so a page never carries both sets.
 */
export const readPageSeo = (data: unknown): DiscordEmbedSeo | null => {
  if (typeof data !== "object" || data === null || !("seo" in data)) {
    return null;
  }

  const seo = (data as { seo: unknown }).seo;
  if (
    typeof seo === "object" &&
    seo !== null &&
    typeof (seo as DiscordEmbedSeo).title === "string" &&
    typeof (seo as DiscordEmbedSeo).canonicalUrl === "string"
  ) {
    return seo as DiscordEmbedSeo;
  }

  return null;
};
