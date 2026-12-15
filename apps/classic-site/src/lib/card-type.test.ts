import { describe, expect, it } from "vitest";
import {
  cardAttrIconURL,
  cardFrameURL,
  cardRarityNumber,
  cardStarCount,
  cardStarURL,
  isBirthdayCard,
  isTrainableCard,
  isTrainedOnlyCard,
  masterRankIconURL
} from "./card-type";

const birthday = { rarityType: "rarity_birthday" };
const fourStar = { rarityType: "rarity_4" };
const twoStar = { rarityType: "rarity_2" };

describe("card kinds", () => {
  it("tells birthday cards apart", () => {
    expect(isBirthdayCard(birthday)).toBe(true);
    expect(isBirthdayCard(fourStar)).toBe(false);
  });

  it("trains only three and four star cards", () => {
    expect(isTrainableCard({ rarityType: "rarity_3" })).toBe(true);
    expect(isTrainableCard(fourStar)).toBe(true);
    expect(isTrainableCard(twoStar)).toBe(false);
    expect(isTrainableCard(birthday)).toBe(false);
  });

  it("shows only the trained image of a trainable card trained from the start", () => {
    expect(isTrainedOnlyCard({ ...fourStar, initialSpecialTrainingStatus: "done" })).toBe(true);
    expect(isTrainedOnlyCard({ ...fourStar, initialSpecialTrainingStatus: null })).toBe(false);
    expect(isTrainedOnlyCard({ ...twoStar, initialSpecialTrainingStatus: "done" })).toBe(false);
  });
});

describe("card stars", () => {
  it("reads the rarity number and counts a birthday card as 0", () => {
    expect(cardRarityNumber("rarity_3")).toBe(3);
    expect(cardRarityNumber("rarity_birthday")).toBe(0);
    expect(cardRarityNumber("rarity_5")).toBe(0);
    expect(cardRarityNumber(null)).toBe(0);
  });

  it("shows one star on a birthday frame and the rarity otherwise", () => {
    expect(cardStarCount(birthday)).toBe(1);
    expect(cardStarCount(fourStar)).toBe(4);
  });

  it("draws the birthday, trained or normal star", () => {
    expect(cardStarURL(birthday, true)).toBe("/classic/card_rarity/rarity_birthday.png");
    expect(cardStarURL(fourStar, true)).toBe("/classic/card_rarity/rarity_star_afterTraining.png");
    expect(cardStarURL(fourStar, false)).toBe("/classic/card_rarity/rarity_star_normal.png");
  });
});

describe("card frame images", () => {
  it("draws the frame of the rarity at each size", () => {
    expect(cardFrameURL(fourStar, "S")).toBe("/classic/card_frame/cardFrame_S_4.png");
    expect(cardFrameURL(twoStar, "L")).toBe("/classic/card_frame/cardFrame_L_2.png");
  });

  it("draws the birthday frame for a birthday card or an unknown rarity", () => {
    expect(cardFrameURL(birthday, "M")).toBe("/classic/card_frame/cardFrame_M_bd.png");
    expect(cardFrameURL({ rarityType: null }, "S")).toBe("/classic/card_frame/cardFrame_S_bd.png");
  });

  it("draws the icon of a known attribute only", () => {
    expect(cardAttrIconURL("cool")).toBe("/classic/card_attr/icon_attribute_cool.png");
    expect(cardAttrIconURL("fire")).toBeNull();
    expect(cardAttrIconURL(null)).toBeNull();
  });

  it("draws the master rank icon for ranks 0 to 5", () => {
    expect(masterRankIconURL(0)).toBe("/classic/master_rank/masterRank_S_0.png");
    expect(masterRankIconURL(5, "L")).toBe("/classic/master_rank/masterRank_L_5.png");
    expect(masterRankIconURL(6)).toBeNull();
    expect(masterRankIconURL(-1)).toBeNull();
    expect(masterRankIconURL(1.5)).toBeNull();
  });
});
