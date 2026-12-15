import { getCardThumbnailAssetURL } from "#lib/assets/index.js";
import { getComposedCardThumbnailURL } from "#lib/composed-image.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { resolveCardTrained, type CardTrainingMetadata } from "@platform/ui-shell/card-thumbnail";

export type { CardTrainingMetadata } from "@platform/ui-shell/card-thumbnail";
export { isTrainedOnlyCard, resolveCardTrained } from "@platform/ui-shell/card-thumbnail";

export const getCardThumbnailPresentation = (
  card: CardTrainingMetadata & { assetBundleName: string | null; attr: string | null },
  region: SupportedRegion,
  selectedTrained = false
): {
  src: string | null;
  fallbackSrc: string | null;
  trained: boolean;
  composedSrc: string | null;
} => {
  const trained = resolveCardTrained(card, selectedTrained);
  return {
    src: card.assetBundleName
      ? getCardThumbnailAssetURL(card.assetBundleName, trained, "jp")
      : null,
    fallbackSrc:
      card.assetBundleName && region !== "jp"
        ? getCardThumbnailAssetURL(card.assetBundleName, trained, region)
        : null,
    trained,
    composedSrc: getComposedCardThumbnailURL(card, region, trained)
  };
};

const CARD_ATTRIBUTES = new Set(["cool", "cute", "happy", "mysterious", "pure"]);

/** Static path of a known attribute's 64px icon; null for a missing or unknown attribute. */
export const getCardAttrIconPath = (attr: string | null): string | null =>
  attr && CARD_ATTRIBUTES.has(attr) ? `card_attr/icon_attribute_${attr}_64.png` : null;

/** Localized rarity and attribute names for the text that stands in for the frame icons. */
export type CardFrameLabels = Readonly<{
  rarity: Readonly<Record<string, string>>;
  attr: Readonly<Record<string, string>>;
}>;

export const createCardFrameLabels = (translate: (key: string) => string): CardFrameLabels => ({
  rarity: {
    rarity_1: translate("cardRarity.rarity_1"),
    rarity_2: translate("cardRarity.rarity_2"),
    rarity_3: translate("cardRarity.rarity_3"),
    rarity_4: translate("cardRarity.rarity_4"),
    rarity_birthday: translate("cardRarity.rarity_birthday")
  },
  attr: {
    cool: translate("cool"),
    cute: translate("cute"),
    happy: translate("happy"),
    mysterious: translate("mysterious"),
    pure: translate("pure")
  }
});

/**
 * Text equivalent of the decorative frame overlay, such as `4 stars, Cool`;
 * only known rarities and attributes are named, and an empty string means neither is known.
 */
export const getCardFrameLabel = (
  card: { rarityType: string | null; attr: string | null },
  labels: CardFrameLabels
): string => {
  const pick = (names: Readonly<Record<string, string>>, value: string | null): string | null =>
    value && Object.hasOwn(names, value) ? names[value] : null;
  return [pick(labels.rarity, card.rarityType), pick(labels.attr, card.attr)]
    .filter((part) => part !== null)
    .join(", ");
};
