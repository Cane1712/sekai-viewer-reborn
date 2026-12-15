import { describe, expect, it } from "vitest";
import {
  CARD_GACHA_RESULT_HEIGHT,
  CARD_GACHA_RESULT_SCALE,
  CARD_GACHA_RESULT_WIDTH,
  getCardGachaResultLayout,
  type CardGachaResultSpec
} from "./card-gacha-result";

const spec = (overrides: Partial<CardGachaResultSpec> = {}): CardGachaResultSpec => ({
  kind: "card-gacha-result",
  region: "kr",
  assetBundleName: "res010_no020",
  trained: false,
  rarity: "4",
  attr: "mysterious",
  masterRank: null,
  ...overrides
});

const sprite = (name: string, x: number, y: number, width: number, height: number) => ({
  source: { kind: "static", name },
  x,
  y,
  width,
  height,
  fit: "contain",
  shadows: []
});

describe("card gacha result layout", () => {
  it("is the game's 320×180 card, the landscape card scaled by 0.34", () => {
    expect(CARD_GACHA_RESULT_SCALE).toBe(0.34);
    expect([CARD_GACHA_RESULT_WIDTH, CARD_GACHA_RESULT_HEIGHT]).toEqual([320, 180]);
  });

  it("scales every landscape box by 0.34, each edge rounded on its own", () => {
    const layout = getCardGachaResultLayout(spec({ masterRank: 4 }));
    expect(layout).toMatchObject({ width: 320, height: 180, opaque: true });
    expect(layout.layers.slice(0, 2)).toEqual([
      {
        source: {
          kind: "remote",
          key: "character/member_small/res010_no020/card_normal.webp",
          regions: ["jp", "kr"]
        },
        x: 0,
        y: 0,
        width: 320,
        height: 180,
        fit: "cover",
        shadows: []
      },
      {
        source: { kind: "static", name: "card-frames/cardFrame_L_4.png" },
        x: 0,
        y: 0,
        width: 320,
        height: 180,
        fit: "fill",
        shadows: []
      }
    ]);
    expect(layout.layers.slice(2)).toEqual([
      // 812 × 0.34 = 276.08 to 900 × 0.34 = 306, 92 × 0.34 = 31.28.
      sprite("card-icons/icon_attribute_mysterious_88.png", 276, 0, 30, 31),
      // x 24.2 × 0.34 = 8.228 to 27.19; star tops 446.48, 398.42, 350.35, 302.28 × 0.34.
      sprite("card-icons/rarity_star_normal.png", 8, 152, 19, 19),
      sprite("card-icons/rarity_star_normal.png", 8, 135, 19, 19),
      sprite("card-icons/rarity_star_normal.png", 8, 119, 19, 19),
      sprite("card-icons/rarity_star_normal.png", 8, 103, 19, 19),
      // 812 × 0.34 = 276.08 and 402 × 0.34 = 136.68, 104 × 0.34 = 35.36.
      sprite("master-rank/masterRank_L_4.png", 276, 137, 35, 35)
    ]);
  });

  it("draws no master rank without one", () => {
    const layers = getCardGachaResultLayout(spec({ rarity: "bd", trained: true })).layers;
    expect(layers.map((layer) => layer.source)).toEqual([
      {
        kind: "remote",
        key: "character/member_small/res010_no020/card_after_training.webp",
        regions: ["jp", "kr"]
      },
      { kind: "static", name: "card-frames/cardFrame_L_bd.png" },
      { kind: "static", name: "card-icons/icon_attribute_mysterious_88.png" },
      { kind: "static", name: "card-icons/rarity_birthday.png" }
    ]);
  });
});
