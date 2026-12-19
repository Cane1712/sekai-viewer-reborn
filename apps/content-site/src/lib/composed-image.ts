import { PUBLIC_COMPOSED_CARD_THUMBNAILS } from "$app/env/public";
import {
  buildPictureUrl,
  isCardDeckLevel,
  isCardMasterRank,
  toCardThumbnailSpec
} from "@platform/image-composer";
import type { HonorDegreeInput, HonorDegreeSlot } from "@platform/ui-shell";
import { toHonorPictureSpec } from "@platform/ui-shell/honor-degree-adapter";
import type { SupportedRegion } from "#lib/domain/regions.js";

/** Where `src/routes/img/[...path]/+server.ts` serves the composed pictures. */
export const COMPOSED_IMAGE_BASE = "/img";

/**
 * The composed picture of a card's framed square thumbnail (art, frame, attribute, stars), or
 * null to keep the layered thumbnail: while `PUBLIC_COMPOSED_CARD_THUMBNAILS` is off, and for a
 * card whose values the picture URL cannot name. `trained` is the artwork state the layered
 * thumbnail shows (`resolveCardTrained`). `level` (1–60) adds the level bar and `masterRank`
 * (1–5) the master rank diamond; a value outside those ranges keeps the layered thumbnail too.
 */
export const getComposedCardThumbnailURL = (
  card: { assetBundleName: string | null; rarityType: string | null; attr: string | null },
  region: SupportedRegion,
  trained: boolean,
  { level = null, masterRank = null }: { level?: number | null; masterRank?: number | null } = {}
): string | null => {
  if (PUBLIC_COMPOSED_CARD_THUMBNAILS !== "true") return null;
  if (level !== null && !isCardDeckLevel(level)) return null;
  if (masterRank !== null && !isCardMasterRank(masterRank)) return null;
  const spec = toCardThumbnailSpec({ ...card, region, trained });
  return spec === null
    ? null
    : buildPictureUrl({ ...spec, level, masterRank }, COMPOSED_IMAGE_BASE);
};

/**
 * The composed picture of an honor as the layered `HonorDegree` draws it in `slot`, or null to
 * keep the layered SVG: while `PUBLIC_COMPOSED_CARD_THUMBNAILS` is off, for an empty slot, and for
 * an honor whose sources the picture URL cannot name (`toHonorPictureSpec`).
 */
export const getComposedHonorURL = (
  honor: HonorDegreeInput | null | undefined,
  region: SupportedRegion,
  slot: HonorDegreeSlot = "main"
): string | null => {
  if (PUBLIC_COMPOSED_CARD_THUMBNAILS !== "true") return null;
  const spec = toHonorPictureSpec(honor, region, slot);
  return spec === null ? null : buildPictureUrl(spec, COMPOSED_IMAGE_BASE);
};
