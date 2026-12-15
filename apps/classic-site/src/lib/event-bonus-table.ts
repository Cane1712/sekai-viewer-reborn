// The event rarity x master rank bonus table: the rows are the card rarities in rarity order
// (birthday after 4 stars), the columns the master ranks ascending.
import type { EventRarityBonusRate } from "#content/lib/domain/event-detail.js";

const raritySortValue = (rarityType: string): number => {
  if (rarityType === "rarity_birthday") return 5;
  const value = Number(rarityType.split("_")[1]);
  return Number.isFinite(value) ? value : 0;
};

export const eventRarityRows = (rates: readonly EventRarityBonusRate[]): string[] =>
  [...new Set(rates.flatMap((rate) => (rate.cardRarityType ? [rate.cardRarityType] : [])))].sort(
    (left, right) => raritySortValue(left) - raritySortValue(right)
  );

export const eventMasterRankColumns = (rates: readonly EventRarityBonusRate[]): number[] =>
  [...new Set(rates.flatMap((rate) => (rate.masterRank === null ? [] : [rate.masterRank])))].sort(
    (left, right) => left - right
  );

export const eventRarityBonusRate = (
  rates: readonly EventRarityBonusRate[],
  rarityType: string,
  masterRank: number
): number | null =>
  rates.find((rate) => rate.cardRarityType === rarityType && rate.masterRank === masterRank)
    ?.bonusRate ?? null;
