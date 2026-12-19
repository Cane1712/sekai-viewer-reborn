// URLs of the composed card pictures that `src/routes/img/[...path]/+server.ts` serves
// (`@platform/image-composer`): one picture holds the art, the frame, the attribute and the stars.
import { PUBLIC_COMPOSED_CARD_THUMBNAILS } from "$app/env/public";
import { buildPictureUrl, isCardMasterRank, toCardThumbnailSpec } from "@platform/image-composer";

/** Where the composed pictures are served. */
export const COMPOSED_IMAGE_BASE = "/img";

/** Whether composed pictures are on (PUBLIC_COMPOSED_CARD_THUMBNAILS). */
export const composedImagesOn = (): boolean => PUBLIC_COMPOSED_CARD_THUMBNAILS === "true";

type PictureCard = {
  readonly assetBundleName: string | null;
  readonly rarity: string | null;
  readonly attr: string | null;
};

const thumbnailSpec = (card: PictureCard, region: string, trained: boolean) =>
  !composedImagesOn()
    ? null
    : toCardThumbnailSpec({
        region,
        assetBundleName: card.assetBundleName,
        trained,
        rarityType: card.rarity,
        attr: card.attr
      });

/** The visitor's level and master rank of a card, drawn on its thumbnail. */
export type ThumbnailMarks = { readonly level: number | null; readonly masterRank: number };

/**
 * The composed framed square thumbnail of a card, or null when pictures are off or for a card
 * whose values the picture URL cannot name (the layered thumbnail draws it). `trained` is the art
 * the thumbnail shows; `marks` adds the level bar and the master rank diamond.
 */
export const composedThumbnailUrl = (
  card: PictureCard,
  region: string,
  trained: boolean,
  marks: ThumbnailMarks | null = null
): string | null => {
  const spec = thumbnailSpec(card, region, trained);
  if (spec === null) return null;
  const level = marks?.level ?? null;
  const masterRank = marks && isCardMasterRank(marks.masterRank) ? marks.masterRank : null;
  return buildPictureUrl(
    {
      ...spec,
      level: level !== null && level >= 1 && level <= 60 ? level : null,
      masterRank
    },
    COMPOSED_IMAGE_BASE
  );
};

/** The composed landscape card (940×530, the in-game layout), for sharing and link previews. */
export const composedLandscapeUrl = (
  card: PictureCard,
  region: string,
  trained: boolean
): string | null => {
  const spec = thumbnailSpec(card, region, trained);
  return spec === null
    ? null
    : buildPictureUrl(
        {
          kind: "card-landscape",
          region: spec.region,
          assetBundleName: spec.assetBundleName,
          trained: spec.trained,
          rarity: spec.rarity,
          attr: spec.attr,
          masterRank: null
        },
        COMPOSED_IMAGE_BASE
      );
};
