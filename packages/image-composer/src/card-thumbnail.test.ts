import { describe, expect, it } from "vitest";
import { getLevelTextLayers } from "./level-text";
import {
  CARD_THUMBNAIL_ATTR_ICON,
  CARD_THUMBNAIL_FRAME_BOTTOM_BAND,
  CARD_THUMBNAIL_LEVEL_BAR,
  CARD_THUMBNAIL_MASTER_RANK,
  CARD_THUMBNAIL_ROW_BOTTOM,
  CARD_THUMBNAIL_SIZE,
  CARD_THUMBNAIL_STAR,
  getCardThumbnailLayout,
  toCardRarity,
  toCardThumbnailSpec,
  type CardThumbnailSpec
} from "./card-thumbnail";

const spec = (overrides: Partial<CardThumbnailSpec> = {}): CardThumbnailSpec => ({
  kind: "card-thumbnail",
  region: "en",
  assetBundleName: "res001_no001",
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
  fit: "contain"
});

const art = (key: string, regions: readonly string[] = ["jp", "en"]) => ({
  source: { kind: "remote", key, regions },
  x: 0,
  y: 0,
  width: 152,
  height: 152,
  fit: "cover"
});

const frame = (rarity: string) => ({
  source: { kind: "static", name: `card-frames/cardFrame_S_${rarity}.png` },
  x: 0,
  y: 0,
  width: 152,
  height: 152,
  fit: "fill"
});

const attrIcon = (attr: string) => sprite(`card-icons/icon_attribute_${attr}_64.png`, 2, 0, 34, 36);

/** The stars' pixel boxes: x 4.34 + 22 × index, each rounded edge by edge. */
const starRow = (name: string, count: number, y: number) =>
  [4, 26, 48, 70].slice(0, count).map((x) => sprite(name, x, y, 22));

describe("card thumbnail geometry", () => {
  it("keeps the game's canvas, attribute, star, bar and master rank sizes", () => {
    expect(CARD_THUMBNAIL_SIZE).toBe(152);
    expect(CARD_THUMBNAIL_ATTR_ICON).toEqual({ x: 2, y: 0, width: 34.23, height: 36.36 });
    expect(CARD_THUMBNAIL_STAR).toEqual({ x: 4.34, size: 22, step: 22 });
    expect(CARD_THUMBNAIL_LEVEL_BAR).toEqual({
      y: 120,
      height: 32,
      color: { r: 0x44, g: 0x44, b: 0x66, alpha: 1 },
      textX: 9.5,
      baseline: 143,
      textSize: 24
    });
    expect(CARD_THUMBNAIL_MASTER_RANK).toEqual({ size: 54 });
  });

  it("ends the star row 33.73 above the bottom with the bar, or above the frame's band without", () => {
    expect(CARD_THUMBNAIL_FRAME_BOTTOM_BAND).toBe(6);
    expect(CARD_THUMBNAIL_ROW_BOTTOM.withLevel).toBeCloseTo(118.27, 6);
    expect(CARD_THUMBNAIL_ROW_BOTTOM.withoutLevel).toBe(142);
  });
});

describe("card thumbnail layout", () => {
  it("draws the art, frame, attribute and a star row near the bottom without a bar", () => {
    expect(getCardThumbnailLayout(spec())).toEqual({
      width: 152,
      height: 152,
      layers: [
        art("thumbnail/chara/res001_no001_normal.webp"),
        frame("4"),
        attrIcon("cool"),
        ...starRow("card-icons/rarity_star_normal.png", 4, 120)
      ]
    });
  });

  it("draws the bar and its level under the frame, and moves the stars above it", () => {
    const layout = getCardThumbnailLayout(spec({ level: 60, trained: true, region: "jp" }));
    expect(layout.layers).toEqual([
      art("thumbnail/chara/res001_no001_after_training.webp", ["jp"]),
      {
        source: { kind: "solid", color: { r: 0x44, g: 0x44, b: 0x66, alpha: 1 } },
        x: 0,
        y: 120,
        width: 152,
        height: 32,
        fit: "fill"
      },
      // The text as `getLevelTextLayers` lays it out (its exact boxes are tested there).
      ...getLevelTextLayers("Lv.60", 9.5, 143, 24),
      frame("4"),
      attrIcon("cool"),
      ...starRow("card-icons/rarity_star_afterTraining.png", 4, 96)
    ]);
  });

  it("draws the master rank in the bottom right corner, with or without the bar", () => {
    const withoutBar = getCardThumbnailLayout(spec({ masterRank: 5, rarity: "2" })).layers;
    expect(withoutBar.at(-1)).toEqual(sprite("master-rank/masterRank_S_5.png", 98, 98, 54));
    expect(withoutBar.slice(-3, -1)).toEqual(starRow("card-icons/rarity_star_normal.png", 2, 120));

    const withBar = getCardThumbnailLayout(spec({ masterRank: 1, level: 1 })).layers;
    expect(withBar.at(-1)).toEqual(sprite("master-rank/masterRank_S_1.png", 98, 98, 54));
    expect(withBar.slice(2, 6).map((layer) => layer.source)).toEqual(
      ["L", "v", "dot", "1"].map((name) => ({
        kind: "static",
        name: `level-glyphs/glyph_${name}.png`
      }))
    );
  });

  it("puts a one-digit level straight after the dot", () => {
    const layers = getCardThumbnailLayout(spec({ level: 7 })).layers.filter(
      ({ source }) => source.kind === "static" && source.name.startsWith("level-glyphs/")
    );
    expect(layers).toEqual(getLevelTextLayers("Lv.7", 9.5, 143, 24));
  });

  it("reads JP art only for the JP region", () => {
    const [layer] = getCardThumbnailLayout(spec({ region: "jp" })).layers;
    expect(layer).toEqual(art("thumbnail/chara/res001_no001_normal.webp", ["jp"]));
  });

  it("uses the trained art and trained stars for a trained card", () => {
    const layers = getCardThumbnailLayout(spec({ trained: true, rarity: "3" })).layers;
    expect(layers[0]).toEqual(art("thumbnail/chara/res001_no001_after_training.webp"));
    expect(layers[1]).toEqual(frame("3"));
    expect(layers.slice(3)).toEqual(starRow("card-icons/rarity_star_afterTraining.png", 3, 120));
  });

  it("draws the birthday frame and one birthday icon whatever the artwork state", () => {
    for (const trained of [false, true]) {
      const layers = getCardThumbnailLayout(spec({ rarity: "bd", trained, attr: "pure" })).layers;
      expect(layers[1]).toEqual(frame("bd"));
      expect(layers[2]).toEqual(attrIcon("pure"));
      expect(layers.slice(3)).toEqual(starRow("card-icons/rarity_birthday.png", 1, 120));
    }
  });

  it("draws one star per level", () => {
    for (const [rarity, count] of [
      ["1", 1],
      ["2", 2],
      ["3", 3],
      ["4", 4]
    ] as const) {
      expect(getCardThumbnailLayout(spec({ rarity })).layers.slice(3)).toHaveLength(count);
    }
  });
});

describe("toCardRarity", () => {
  it("maps the known rarity types and rejects anything else", () => {
    expect(toCardRarity("rarity_1")).toBe("1");
    expect(toCardRarity("rarity_4")).toBe("4");
    expect(toCardRarity("rarity_birthday")).toBe("bd");
    for (const value of ["rarity_5", "rarity_0", "4", "", null, undefined]) {
      expect(toCardRarity(value)).toBeNull();
    }
  });
});

describe("toCardThumbnailSpec", () => {
  const card = {
    region: "tw",
    assetBundleName: "res021_no035",
    trained: true,
    rarityType: "rarity_3",
    attr: "mysterious"
  };

  it("builds the spec of a card whose values all have a name", () => {
    expect(toCardThumbnailSpec(card)).toEqual({
      kind: "card-thumbnail",
      region: "tw",
      assetBundleName: "res021_no035",
      trained: true,
      rarity: "3",
      attr: "mysterious",
      masterRank: null,
      level: null
    });
  });

  it.each([
    ["an unknown region", { region: "xx" }],
    ["a missing asset bundle name", { assetBundleName: null }],
    ["an asset bundle name with a slash", { assetBundleName: "res001/no001" }],
    ["an asset bundle name with a dot", { assetBundleName: "res001.no001" }],
    ["an asset bundle name with upper case", { assetBundleName: "Res001_no001" }],
    ["an asset bundle name with a double underscore", { assetBundleName: "res001__no001" }],
    ["an over-long asset bundle name", { assetBundleName: "a".repeat(65) }],
    ["an unknown rarity", { rarityType: "rarity_5" }],
    ["a missing attribute", { attr: null }],
    ["an unknown attribute", { attr: "fire" }]
  ])("returns null for %s", (_label, overrides) => {
    expect(toCardThumbnailSpec({ ...card, ...overrides })).toBeNull();
  });
});
