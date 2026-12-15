// What kind of card this is and the static images its frames are drawn from (browser-safe).
import { getDynamicStaticAssetURL } from "#content/lib/assets/static.js";

export type CardTypeSource = {
  rarityType: string | null;
  initialSpecialTrainingStatus?: string | null;
};

export const isBirthdayCard = (card: CardTypeSource): boolean =>
  card.rarityType === "rarity_birthday";

/** Three and four star cards have an after training image. */
export const isTrainableCard = (card: CardTypeSource): boolean =>
  card.rarityType === "rarity_3" || card.rarityType === "rarity_4";

/** A trainable card that is trained from the start shows only the trained image. */
export const isTrainedOnlyCard = (card: CardTypeSource): boolean =>
  card.initialSpecialTrainingStatus === "done" && isTrainableCard(card);

/** The rarity number (birthday 0). */
export const cardRarityNumber = (rarityType: string | null): number => {
  const match = /^rarity_([1-4])$/.exec(rarityType ?? "");
  return match ? Number(match[1]) : 0;
};

/** How many stars a frame shows: one for a birthday card. */
export const cardStarCount = (card: CardTypeSource): number =>
  isBirthdayCard(card) ? 1 : cardRarityNumber(card.rarityType);

/** The frame key: the rarity number, or `bd` for birthday cards. */
const frameKey = (card: CardTypeSource): string =>
  isBirthdayCard(card) ? "bd" : String(cardRarityNumber(card.rarityType) || "bd");

/** Thumbnail frame (S), card art frame (L) or medium cutout frame (M). */
export const cardFrameURL = (card: CardTypeSource, size: "S" | "M" | "L"): string =>
  getDynamicStaticAssetURL(`card_frame/cardFrame_${size}_${frameKey(card)}.png`);

const ATTRIBUTES = new Set(["cute", "mysterious", "cool", "happy", "pure"]);

export const cardAttrIconURL = (attr: string | null): string | null =>
  attr && ATTRIBUTES.has(attr)
    ? getDynamicStaticAssetURL(`card_attr/icon_attribute_${attr}.png`)
    : null;

/** The star a frame shows: birthday, after training or normal. */
export const cardStarURL = (card: CardTypeSource, trained: boolean): string =>
  getDynamicStaticAssetURL(
    isBirthdayCard(card)
      ? "card_rarity/rarity_birthday.png"
      : `card_rarity/rarity_star_${trained ? "afterTraining" : "normal"}.png`
  );

export const masterRankIconURL = (rank: number, size: "S" | "L" = "S"): string | null =>
  Number.isInteger(rank) && rank >= 0 && rank <= 5
    ? getDynamicStaticAssetURL(`master_rank/masterRank_${size}_${rank}.png`)
    : null;
