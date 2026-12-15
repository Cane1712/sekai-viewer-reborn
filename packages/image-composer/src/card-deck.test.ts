import { describe, expect, it } from "vitest";
import {
  CARD_DECK_ATTR_ICON,
  CARD_DECK_FRAME_BOTTOM_BAND,
  CARD_DECK_HEIGHT,
  CARD_DECK_LEVEL_BAR,
  CARD_DECK_MASTER_RANK,
  CARD_DECK_MAX_LEVEL,
  CARD_DECK_ROW_BOTTOM,
  CARD_DECK_SLIM_WIDTH,
  CARD_DECK_STAR,
  CARD_DECK_WIDTH,
  getCardDeckArtKey,
  getCardDeckLayout,
  getCardDeckSlimLayout,
  isCardDeckLevel,
  type CardDeckSlimSpec,
  type CardDeckSpec
} from "./card-deck";

const spec = (overrides: Partial<CardDeckSpec> = {}): CardDeckSpec => ({
  kind: "card-deck",
  region: "en",
  assetBundleName: "res001_no004",
  trained: false,
  rarity: "4",
  attr: "cool",
  masterRank: null,
  level: null,
  ...overrides
});

const sprite = (name: string, x: number, y: number, width: number, height = width) => ({
  source: { kind: "static", name },
  x,
  y,
  width,
  height,
  fit: "contain",
  shadows: []
});

const art = (key: string, width: number, regions: readonly string[] = ["jp", "en"]) => ({
  source: { kind: "remote", key, regions },
  x: 0,
  y: 0,
  width,
  height: 512,
  fit: "cover",
  shadows: []
});

const starRow = (name: string, count: number, y: number) =>
  Array.from({ length: count }, (_, index) => sprite(name, 8 + index * 40, y, 40));

describe("deck card geometry", () => {
  it("keeps the game's card, attribute, bar and master rank sizes", () => {
    expect([CARD_DECK_WIDTH, CARD_DECK_HEIGHT, CARD_DECK_SLIM_WIDTH]).toEqual([310, 512, 200]);
    expect(CARD_DECK_ATTR_ICON).toEqual({ x: 8, y: 0, width: 64, height: 68 });
    expect(CARD_DECK_LEVEL_BAR.height).toBe(56.39);
    expect(CARD_DECK_LEVEL_BAR.y).toBeCloseTo(455.61, 6);
    expect(CARD_DECK_MASTER_RANK.size).toBeCloseTo(83.6, 6);
  });

  it("puts the row of stars and rank above the bar, or above the frame's band without it", () => {
    expect(CARD_DECK_FRAME_BOTTOM_BAND).toBe(8);
    expect(CARD_DECK_STAR).toEqual({ x: 8, size: 40, step: 40 });
    expect(CARD_DECK_ROW_BOTTOM.withLevel).toBeCloseTo(451.61, 6);
    expect(CARD_DECK_ROW_BOTTOM.withoutLevel).toBe(496);
  });

  it("accepts the levels 1 to 60", () => {
    expect(CARD_DECK_MAX_LEVEL).toBe(60);
    expect([1, 30, 60].every(isCardDeckLevel)).toBe(true);
    expect([0, 61, 1.5, -1].some(isCardDeckLevel)).toBe(false);
  });

  it("reads the member_cutout art", () => {
    expect(getCardDeckArtKey("res001_no004", false)).toBe(
      "character/member_cutout/res001_no004/normal.webp"
    );
    expect(getCardDeckArtKey("res001_no004", true)).toBe(
      "character/member_cutout/res001_no004/after_training.webp"
    );
  });
});

describe("deck card layout", () => {
  const frame = (rarity: string) => ({
    source: { kind: "static", name: `card-frames/cardFrame_M_${rarity}.png` },
    x: 0,
    y: 0,
    width: 310,
    height: 512,
    fit: "cover",
    shadows: []
  });

  it("draws the art, frame, attribute and a star row near the bottom without a bar", () => {
    expect(getCardDeckLayout(spec())).toEqual({
      width: 310,
      height: 512,
      opaque: true,
      layers: [
        art("character/member_cutout/res001_no004/normal.webp", 310),
        frame("4"),
        sprite("card-icons/icon_attribute_cool_64.png", 8, 0, 64, 68),
        ...starRow("card-icons/rarity_star_normal.png", 4, 456)
      ]
    });
  });

  it("draws the bar and its level under the frame, and moves the stars above it", () => {
    const layout = getCardDeckLayout(spec({ level: 60, trained: true, region: "jp" }));
    expect(layout.layers).toEqual([
      art("character/member_cutout/res001_no004/after_training.webp", 310, ["jp"]),
      {
        source: { kind: "solid", color: { r: 0, g: 0, b: 0, alpha: 0.6 } },
        x: 0,
        y: 456,
        width: 310,
        height: 56,
        fit: "fill",
        shadows: []
      },
      ...[
        ["L", 16, 15],
        ["v", 31, 16],
        ["dot", 46, 5],
        ["6", 53, 14],
        ["0", 68, 15]
      ].map(([name, x, width]) => ({
        source: { kind: "static", name: `level-glyphs/glyph_${name}.png` },
        x,
        y: 470,
        width,
        height: 26,
        fit: "fill",
        shadows: []
      })),
      frame("4"),
      sprite("card-icons/icon_attribute_cool_64.png", 8, 0, 64, 68),
      ...starRow("card-icons/rarity_star_afterTraining.png", 4, 412)
    ]);
  });

  it("draws the master rank at the bottom right of the row, with or without the bar", () => {
    const withoutBar = getCardDeckLayout(spec({ masterRank: 5, rarity: "2" })).layers;
    expect(withoutBar.at(-1)).toEqual(sprite("master-rank/masterRank_L_5.png", 218, 412, 84));
    expect(withoutBar.slice(-3, -1)).toEqual(starRow("card-icons/rarity_star_normal.png", 2, 456));

    const withBar = getCardDeckLayout(spec({ masterRank: 1, level: 1 })).layers;
    expect(withBar.at(-1)).toEqual(sprite("master-rank/masterRank_L_1.png", 218, 368, 84));
    expect(withBar.slice(2, 6).map((layer) => layer.source)).toEqual(
      ["L", "v", "dot", "1"].map((name) => ({
        kind: "static",
        name: `level-glyphs/glyph_${name}.png`
      }))
    );
  });

  it("draws the birthday frame and one birthday icon", () => {
    const layers = getCardDeckLayout(spec({ rarity: "bd" })).layers;
    expect(layers[1]).toEqual(frame("bd"));
    expect(layers.slice(3)).toEqual(starRow("card-icons/rarity_birthday.png", 1, 456));
  });
});

describe("slim deck card layout", () => {
  const slim = (overrides: Partial<CardDeckSlimSpec> = {}): CardDeckSlimSpec => ({
    kind: "card-deck-slim",
    region: "tw",
    assetBundleName: "res021_no001",
    trained: true,
    rarity: "3",
    attr: "pure",
    ...overrides
  });

  it("draws only the art, the slim frame and the attribute, like the game", () => {
    expect(getCardDeckSlimLayout(slim())).toEqual({
      width: 200,
      height: 512,
      opaque: true,
      layers: [
        art("character/member_cutout/res021_no001/after_training.webp", 200, ["jp", "tw"]),
        {
          source: { kind: "static", name: "card-frames/cardFrame_MSlim_3.png" },
          x: 0,
          y: 0,
          width: 200,
          height: 512,
          fit: "fill",
          shadows: []
        },
        sprite("card-icons/icon_attribute_pure_64.png", 8, 0, 64, 68)
      ]
    });
  });
});
