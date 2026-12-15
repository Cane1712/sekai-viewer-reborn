import { describe, expect, it } from "vitest";
import {
  CARD_THUMBNAIL_ATTR_ICON,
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
  ...overrides
});

const ICON_SHADOWS = [
  { dx: 0, dy: 1.52, sigma: 1.52, opacity: 0.1 },
  { dx: 0, dy: 1.52, sigma: 0.76, opacity: 0.06 }
];

describe("card thumbnail layout", () => {
  it("keeps the overlay geometry of card-thumbnail.svelte in viewBox units", () => {
    expect(CARD_THUMBNAIL_SIZE).toBe(152);
    expect(CARD_THUMBNAIL_ATTR_ICON).toEqual({ x: 0, y: 0, size: 29 });
    expect(CARD_THUMBNAIL_STAR).toEqual({ x: 2, step: 21, y: 73, size: 22 });
  });

  it("draws art, frame, attribute and four stars scaled to 152 pixels", () => {
    const layout = getCardThumbnailLayout(spec());
    expect(layout.width).toBe(152);
    expect(layout.height).toBe(152);
    expect(layout.layers).toEqual([
      {
        source: {
          kind: "remote",
          key: "thumbnail/chara/res001_no001_normal.webp",
          regions: ["jp", "en"]
        },
        x: 0,
        y: 0,
        width: 152,
        height: 152,
        fit: "cover",
        shadows: []
      },
      {
        source: { kind: "static", name: "card-frames/cardFrame_S_4.png" },
        x: 0,
        y: 0,
        width: 152,
        height: 152,
        fit: "fill",
        shadows: []
      },
      {
        source: { kind: "static", name: "card-icons/icon_attribute_cool_64.png" },
        x: 0,
        y: 0,
        width: 44,
        height: 44,
        fit: "contain",
        shadows: ICON_SHADOWS
      },
      ...[3, 35, 67, 99].map((x) => ({
        source: { kind: "static", name: "card-icons/rarity_star_normal.png" },
        x,
        y: 111,
        width: 33,
        height: 33,
        fit: "contain",
        shadows: ICON_SHADOWS
      }))
    ]);
  });

  it("reads JP art only for the JP region", () => {
    const [art] = getCardThumbnailLayout(spec({ region: "jp" })).layers;
    expect(art?.source).toEqual({
      kind: "remote",
      key: "thumbnail/chara/res001_no001_normal.webp",
      regions: ["jp"]
    });
  });

  it("uses the trained art and trained stars for a trained card", () => {
    const layers = getCardThumbnailLayout(spec({ trained: true, rarity: "3" })).layers;
    expect(layers[0]?.source).toMatchObject({
      key: "thumbnail/chara/res001_no001_after_training.webp"
    });
    expect(layers[1]?.source).toEqual({ kind: "static", name: "card-frames/cardFrame_S_3.png" });
    const stars = layers.slice(3);
    expect(stars).toHaveLength(3);
    expect(stars.map((star) => star.source)).toEqual(
      Array(3).fill({ kind: "static", name: "card-icons/rarity_star_afterTraining.png" })
    );
  });

  it("draws the birthday frame and one birthday icon whatever the artwork state", () => {
    for (const trained of [false, true]) {
      const layers = getCardThumbnailLayout(spec({ rarity: "bd", trained, attr: "pure" })).layers;
      expect(layers[1]?.source).toEqual({ kind: "static", name: "card-frames/cardFrame_S_bd.png" });
      expect(layers[2]?.source).toEqual({
        kind: "static",
        name: "card-icons/icon_attribute_pure_64.png"
      });
      expect(layers.slice(3)).toEqual([
        expect.objectContaining({
          source: { kind: "static", name: "card-icons/rarity_birthday.png" },
          x: 3,
          y: 111
        })
      ]);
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
      attr: "mysterious"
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
