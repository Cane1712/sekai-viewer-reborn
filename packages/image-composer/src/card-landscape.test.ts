import { describe, expect, it } from "vitest";
import {
  CARD_LANDSCAPE_ATTR_ICON,
  CARD_LANDSCAPE_HEIGHT,
  CARD_LANDSCAPE_MASTER_RANK,
  CARD_LANDSCAPE_STAR,
  CARD_LANDSCAPE_WIDTH,
  getCardLandscapeLayout,
  getCardLandscapeStarY,
  getScaledCardLandscapeLayout,
  isCardMasterRank,
  type CardLandscapeSpec
} from "./card-landscape";

const spec = (overrides: Partial<CardLandscapeSpec> = {}): CardLandscapeSpec => ({
  kind: "card-landscape",
  region: "en",
  assetBundleName: "res001_no001",
  trained: false,
  rarity: "4",
  attr: "cool",
  masterRank: null,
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

describe("card landscape geometry", () => {
  it("keeps the game's coordinates on the 940×530 card", () => {
    expect([CARD_LANDSCAPE_WIDTH, CARD_LANDSCAPE_HEIGHT]).toEqual([940, 530]);
    // Right edge 40 from the card's right edge, top at 0.
    expect(CARD_LANDSCAPE_ATTR_ICON).toEqual({ x: 812, y: 0, width: 88, height: 92 });
    expect(CARD_LANDSCAPE_STAR).toEqual({
      x: 24.2,
      size: 55.76,
      columnBottom: 17,
      offsets: [10.76, 58.82, 106.89, 154.96]
    });
    // 24 from the right and bottom edges.
    expect(CARD_LANDSCAPE_MASTER_RANK).toEqual({ x: 812, y: 402, size: 104 });
  });

  it("stacks the stars upwards from 17 above the bottom edge", () => {
    const tops = [0, 1, 2, 3].map(getCardLandscapeStarY);
    [446.48, 398.42, 350.35, 302.28].forEach((top, index) => {
      expect(tops[index]).toBeCloseTo(top, 6);
    });
    // Star i's bottom edge is 17 + offset_i above the canvas bottom.
    expect(CARD_LANDSCAPE_HEIGHT - (tops[0]! + CARD_LANDSCAPE_STAR.size)).toBeCloseTo(27.76, 6);
  });
});

describe("card landscape layout", () => {
  it("draws art, frame, attribute and four stars on an opaque 940×530 canvas", () => {
    const layout = getCardLandscapeLayout(spec());
    expect(layout).toEqual({
      width: 940,
      height: 530,
      opaque: true,
      layers: [
        {
          source: {
            kind: "remote",
            key: "character/member_small/res001_no001/card_normal.webp",
            regions: ["jp", "en"]
          },
          x: 0,
          y: 0,
          width: 940,
          height: 530,
          fit: "cover",
          shadows: []
        },
        {
          source: { kind: "static", name: "card-frames/cardFrame_L_4.png" },
          x: 0,
          y: 0,
          width: 940,
          height: 530,
          fit: "fill",
          shadows: []
        },
        sprite("card-icons/icon_attribute_cool_88.png", 812, 0, 88, 92),
        ...[446, 398, 350, 302].map((y) => sprite("card-icons/rarity_star_normal.png", 24, y, 56))
      ]
    });
  });

  it("reads JP art only for the JP region", () => {
    const [art] = getCardLandscapeLayout(spec({ region: "jp" })).layers;
    expect(art?.source).toMatchObject({ regions: ["jp"] });
  });

  it("uses the trained art and trained stars for a trained card", () => {
    const layers = getCardLandscapeLayout(spec({ trained: true, rarity: "3" })).layers;
    expect(layers[0]?.source).toMatchObject({
      key: "character/member_small/res001_no001/card_after_training.webp"
    });
    expect(layers[1]?.source).toEqual({ kind: "static", name: "card-frames/cardFrame_L_3.png" });
    expect(layers.slice(3).map((layer) => layer.source)).toEqual(
      Array(3).fill({ kind: "static", name: "card-icons/rarity_star_afterTraining.png" })
    );
  });

  it("draws the birthday frame and one birthday icon in the lowest slot", () => {
    const layers = getCardLandscapeLayout(spec({ rarity: "bd", trained: true })).layers;
    expect(layers[1]?.source).toEqual({ kind: "static", name: "card-frames/cardFrame_L_bd.png" });
    expect(layers.slice(3)).toEqual([sprite("card-icons/rarity_birthday.png", 24, 446, 56)]);
  });

  it("draws the master rank only when one is given", () => {
    expect(getCardLandscapeLayout(spec()).layers).toHaveLength(7);
    for (const masterRank of [1, 5] as const) {
      const layers = getCardLandscapeLayout(spec({ rarity: "1", masterRank })).layers;
      expect(layers.at(-1)).toEqual(
        sprite(`master-rank/masterRank_L_${masterRank}.png`, 812, 402, 104)
      );
    }
  });

  it("knows the master ranks 1 to 5; the game draws nothing for rank 0", () => {
    expect([1, 2, 3, 4, 5].every(isCardMasterRank)).toBe(true);
    expect([0, -1, 6, 1.5].some(isCardMasterRank)).toBe(false);
  });

  it("is the scaled layout at scale 1", () => {
    const card = spec({ masterRank: 2 });
    expect(getScaledCardLandscapeLayout(card, 1)).toEqual(getCardLandscapeLayout(card));
  });
});
