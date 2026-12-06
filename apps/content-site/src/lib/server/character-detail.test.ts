import { describe, expect, it } from "vitest";
import { parseRelatedCharacterCards } from "./character-detail";

describe("parseRelatedCharacterCards", () => {
  it("keeps the frame data and release time of each card", () => {
    expect(
      parseRelatedCharacterCards({
        items: [
          {
            id: 1001,
            prefix: "Brand New Day",
            assetbundleName: "res021_no040",
            attr: "cool",
            cardRarity: { cardRarityType: "rarity_4" },
            initialSpecialTrainingStatus: "not_doing",
            releaseAt: 1_764_486_000_000
          },
          { id: 1002 }
        ]
      })
    ).toEqual([
      {
        id: "1001",
        prefix: "Brand New Day",
        assetBundleName: "res021_no040",
        attr: "cool",
        rarityType: "rarity_4",
        initialSpecialTrainingStatus: "not_doing",
        releaseAt: 1_764_486_000_000
      },
      {
        id: "1002",
        prefix: null,
        assetBundleName: null,
        attr: null,
        rarityType: null,
        initialSpecialTrainingStatus: null,
        releaseAt: null
      }
    ]);
  });

  it("returns no cards for a payload without items", () => {
    expect(parseRelatedCharacterCards(null)).toEqual([]);
  });
});
