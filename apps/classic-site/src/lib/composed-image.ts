// Reborn's composed pictures (`#content/lib/composed-image.ts`) as the classic site serves them:
// its own `/img` endpoint, under the base path.
import { getComposedCardThumbnailURL, getComposedHonorURL } from "#content/lib/composed-image.js";
import { stripBase, withBase } from "#classic/paths.js";

const underBase = (url: string | null): string | null => (url === null ? null : withBase(url));

/** `getComposedCardThumbnailURL` under the base path: null keeps the layered thumbnail. */
export const getClassicComposedCardThumbnailURL = (
  ...args: Parameters<typeof getComposedCardThumbnailURL>
): string | null => underBase(getComposedCardThumbnailURL(...args));

/** `getComposedHonorURL` under the base path: null keeps the layered honor. */
export const getClassicComposedHonorURL = (
  ...args: Parameters<typeof getComposedHonorURL>
): string | null => underBase(getComposedHonorURL(...args));

/** The request URL as Reborn's `/img` handler reads it: root-relative, base path removed. */
export const toRootRelativeURL = (url: URL): URL =>
  new URL(`${stripBase(url.pathname)}${url.search}`, url);
