import { PUBLIC_COMPOSED_CARD_THUMBNAILS } from "$app/env/public";
import { buildPictureUrl, toCardThumbnailSpec } from "@platform/image-composer";
import type { SupportedRegion } from "#lib/domain/regions.js";

/** Where `src/routes/img/[...path]/+server.ts` serves the composed pictures. */
export const COMPOSED_IMAGE_BASE = "/img";

/**
 * The composed picture of a card's framed square thumbnail (art, frame, attribute, stars), or
 * null to keep the layered thumbnail: while `PUBLIC_COMPOSED_CARD_THUMBNAILS` is off, and for a
 * card whose values the picture URL cannot name. `trained` is the artwork state the layered
 * thumbnail shows (`resolveCardTrained`).
 */
export const getComposedCardThumbnailURL = (
  card: { assetBundleName: string | null; rarityType: string | null; attr: string | null },
  region: SupportedRegion,
  trained: boolean
): string | null => {
  if (PUBLIC_COMPOSED_CARD_THUMBNAILS !== "true") return null;
  const spec = toCardThumbnailSpec({ ...card, region, trained });
  return spec === null ? null : buildPictureUrl(spec, COMPOSED_IMAGE_BASE);
};
