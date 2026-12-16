import { describe, expect, it } from "vitest";
import {
  getHonorLayout,
  isHonorBundleName,
  isHonorRankMatchBundleName,
  type HonorBondsSpec,
  type HonorEventSpec,
  type HonorLiveMasterSpec,
  type HonorRegularSpec
} from "./honor";
import {
  getHonorEventRankRect,
  getHonorLevelIconCounts,
  getHonorMedalTier,
  getLiveMasterDigitRects,
  getLiveMasterDigits,
  getLiveMasterStarCount
} from "./honor-geometry";
import { HONOR_BONDS_UNIT_COLORS, getHonorBondsUnitColor } from "./honor-unit-colors";
import type { LayerSource, PictureLayer } from "./layout";

const sourceName = (source: LayerSource): string => {
  switch (source.kind) {
    case "static":
      return source.name;
    case "remote":
      return `${source.regions.join("|")}:${source.key}`;
    default:
      return source.kind;
  }
};

/** Each layer as `source @ x,y,w,h fit`, rounded to two decimals. */
const describeLayers = (layers: readonly PictureLayer[]): string[] =>
  layers.map((layer) => {
    const box = [layer.x, layer.y, layer.width, layer.height]
      .map((value) => Number(value.toFixed(2)))
      .join(",");
    return `${sourceName(layer.source)} @ ${box} ${layer.fit}`;
  });

const regular: HonorRegularSpec = {
  kind: "honor-regular",
  region: "en",
  slot: "main",
  body: "honor_0001",
  styled: false,
  rarity: 3,
  level: 7,
  word: null,
  medal: null
};

describe("getHonorLayout", () => {
  it("draws a regular honor's body, centred frame and level stars in the main slot", () => {
    const layout = getHonorLayout(regular);
    expect([layout.width, layout.height, layout.opaque]).toEqual([380, 80, undefined]);
    expect(describeLayers(layout.layers)).toEqual([
      "en:honor/honor_0001/degree_main.webp @ 0,0,380,80 fill",
      "honor/frame_degree_m_3.png @ 0,0,380,80 contain",
      "honor/icon_degreeLv.png @ 51,64,16,16 fill",
      "honor/icon_degreeLv.png @ 67,64,16,16 fill",
      "honor/icon_degreeLv.png @ 83,64,16,16 fill",
      "honor/icon_degreeLv.png @ 99,64,16,16 fill",
      "honor/icon_degreeLv.png @ 115,64,16,16 fill",
      "honor/icon_degreeLv6.png @ 51,64,16,16 fill",
      "honor/icon_degreeLv6.png @ 67,64,16,16 fill"
    ]);
  });

  it("draws a character honor's style background, word and medal under the stars", () => {
    const spec: HonorRegularSpec = {
      ...regular,
      body: "honor_bg_style_01_21",
      styled: true,
      level: 12,
      word: "honor_word_21_01_03",
      medal: 1
    };
    expect(describeLayers(getHonorLayout(spec).layers)).toEqual([
      "jp:honor_background/honor_bg_style_01_21/degree_main.webp @ 0,0,380,80 fill",
      "honor/frame_degree_m_3.png @ 0,0,380,80 contain",
      "jp:honor_word/honor_word_21_01_03.webp @ 0,0,380,80 contain",
      "jp:honor_medal/medal/icon_degree_medal1.webp @ 0,0,64,72 contain",
      "honor/icon_degreeLv.png @ 51,64,16,16 fill",
      "honor/icon_degreeLv.png @ 67,64,16,16 fill"
    ]);
    expect(getHonorLayout(spec).layers[3]?.source).toMatchObject({ optional: true });
    // A sub slot is its own 180-wide root: the same star row, a smaller medal and no word.
    const sub = getHonorLayout({ ...spec, slot: "sub", word: null });
    expect(sub.width).toBe(180);
    expect(describeLayers(sub.layers)).toEqual([
      "jp:honor_background/honor_bg_style_01_21/degree_sub.webp @ 0,0,180,80 fill",
      "honor/frame_degree_s_3.png @ 0,0,180,80 contain",
      "jp:honor_medal/medal/icon_degree_medal1.webp @ 0,0,52,58 contain",
      "honor/icon_degreeLv.png @ 51,64,16,16 fill",
      "honor/icon_degreeLv.png @ 67,64,16,16 fill"
    ]);
  });

  it("places an event rank at its native size by texture width", () => {
    const spec: HonorEventSpec = {
      kind: "honor-event",
      region: "tw",
      slot: "main",
      body: "honor_bg_event_0001",
      rank: "honor_top_000001",
      frame: null,
      rarity: 4
    };
    const main = getHonorLayout(spec);
    expect(describeLayers(main.layers)).toEqual([
      "tw:honor/honor_bg_event_0001/degree_main.webp @ 0,0,380,80 fill",
      "honor/frame_degree_m_4.png @ 0,0,380,80 contain",
      "tw:honor/honor_top_000001/rank_main.webp @ 0,0,380,80 native"
    ]);
    expect(main.layers[2]?.nativeOffsets).toEqual([
      { width: 150, dx: 75, dy: 0 },
      { width: 120, dx: 0, dy: 21 }
    ]);
    expect(
      describeLayers(getHonorLayout({ ...spec, slot: "sub", frame: "event_x_cp1" }).layers)
    ).toEqual([
      "tw:honor/honor_bg_event_0001/degree_sub.webp @ 0,0,180,80 fill",
      "jp:honor_frame/event_x_cp1/frame_degree_s_4.webp @ 0,0,180,80 contain",
      "tw:honor/honor_top_000001/rank_sub.webp @ 0,0,180,80 native"
    ]);
    // The boxes the game's 150×78 and 120×38 textures land in; other widths stay centred.
    expect(getHonorEventRankRect(true, 150, 78)).toEqual({ x: 190, y: 1, width: 150, height: 78 });
    expect(getHonorEventRankRect(false, 120, 38)).toEqual({ x: 30, y: 42, width: 120, height: 38 });
    expect(getHonorEventRankRect(true, 380, 80)).toEqual({ x: 0, y: 0, width: 380, height: 80 });
  });

  it("draws a birthday honor's flowers from its group frame, at most five", () => {
    const layout = getHonorLayout({
      kind: "honor-birthday",
      region: "kr",
      slot: "sub",
      body: "honor_bg_birthday_01_03",
      frame: "honor_frame_birthday_01_03",
      rarity: 2,
      level: 7
    });
    expect(describeLayers(layout.layers)).toEqual([
      "kr:honor/honor_bg_birthday_01_03/degree_sub.webp @ 0,0,180,80 fill",
      "jp:honor_frame/honor_frame_birthday_01_03/frame_degree_s_2.webp @ 0,0,180,80 contain",
      ...[50, 66, 82, 98, 114].map(
        (x) =>
          `jp:honor_frame/honor_frame_birthday_01_03/frame_degree_level_2.webp @ ${x},64,16,16 fill`
      )
    ]);
  });

  it("draws a Live MASTER honor's optional scroll, ten stars and clear count", () => {
    const spec: HonorLiveMasterSpec = {
      kind: "honor-live-master",
      region: "jp",
      slot: "main",
      body: "honor_3009_100",
      rarity: 4,
      level: 13,
      clearCount: 105
    };
    const layout = getHonorLayout(spec);
    const lines = describeLayers(layout.layers);
    expect(lines.slice(0, 3)).toEqual([
      "jp:honor/honor_3009_100/degree_main.webp @ 0,0,380,80 fill",
      "honor/frame_degree_m_4.png @ 0,0,380,80 contain",
      "jp:honor/honor_3009_100/scroll.webp @ 218.2,2.5,101,75 fill"
    ]);
    expect(layout.layers[2]?.source).toMatchObject({ optional: true });
    // Star 1 at the bottom left, an unlit star under each lit one; level 13 lights three.
    expect(lines.filter((line) => line.includes("star_2"))).toHaveLength(10);
    expect(lines.filter((line) => line.includes("star_1"))).toEqual([
      "honor/live-master/live_master_honor_star_1.png @ 222.93,60.17,18,18 fill",
      "honor/live-master/live_master_honor_star_1.png @ 215.09,48.24,18,18 fill",
      "honor/live-master/live_master_honor_star_1.png @ 207.67,34.22,18,18 fill"
    ]);
    expect(lines.filter((line) => line.includes("number_"))).toEqual([
      "honor/live-master/number_1.png @ 249.03,52.01,11.58,19.6 fill",
      "honor/live-master/number_0.png @ 260.24,52.01,14.26,19.6 fill",
      "honor/live-master/number_5.png @ 274.12,52.01,14.26,19.6 fill"
    ]);
    // The sub slot keeps the scroll and the count, not the stars.
    const sub = describeLayers(getHonorLayout({ ...spec, slot: "sub", level: null }).layers);
    expect(sub[2]).toBe("jp:honor/honor_3009_100/scroll.webp @ 40,2.5,101,75 fill");
    expect(sub.some((line) => line.includes("star_"))).toBe(false);
    expect(sub.filter((line) => line.includes("number_"))).toHaveLength(3);
  });

  it("draws a Rank Match honor's body, frame and tier from the JP bucket", () => {
    const spec = {
      kind: "honor-rank-match",
      region: "cn",
      slot: "main",
      body: "season_1",
      tier: "common/tier_3",
      rarity: 2
    } as const;
    expect(describeLayers(getHonorLayout(spec).layers)).toEqual([
      "jp:rank_live/honor/season_1/degree_main.webp @ 0,0,380,80 fill",
      "honor/frame_degree_m_2.png @ 0,0,380,80 contain",
      "jp:rank_live/honor/common/tier_3/main.webp @ 200,1,180,78 fill"
    ]);
    expect(describeLayers(getHonorLayout({ ...spec, slot: "sub", rarity: null }).layers)).toEqual([
      "jp:rank_live/honor/season_1/degree_sub.webp @ 0,0,180,80 fill",
      "jp:rank_live/honor/common/tier_3/sub.webp @ 11,40,158,40 fill"
    ]);
  });

  const bonds: HonorBondsSpec = {
    kind: "honor-bonds",
    region: "en",
    slot: "main",
    left: 21,
    right: 26,
    word: "honorname_2126_01_03",
    rarity: 3,
    level: 3,
    medal: 2
  };

  it("draws a bonds honor's tinted halves, masked characters, word, medal and stars", () => {
    const layout = getHonorLayout(bonds);
    expect(describeLayers(layout.layers)).toEqual([
      "honor/bonds/degree_bgBase.png @ 0,0,380,80 slice",
      "honor/bonds/degree_bgColor.png @ 0,0,193,80 slice",
      "honor/bonds/degree_bgTexture_main.png @ 0,0,380,80 fill",
      "en:bonds_honor/character/chr_sd_21_01.webp?v=2 @ 0,-44,160,136 fill",
      "en:bonds_honor/character/chr_sd_26_01.webp?v=2 @ 220,-44,160,136 fill",
      "honor/frame_degree_m_3.png @ 0,0,380,80 contain",
      "en:bonds_honor/word/honorname_2126_01_03.webp?v=2 @ 0,0,380,80 contain",
      "jp:honor_medal/medal/icon_degree_medal2.webp @ 0,0,64,72 contain",
      "honor/icon_degreeLv.png @ 50,64,16,16 fill",
      "honor/icon_degreeLv.png @ 66,64,16,16 fill",
      "honor/icon_degreeLv.png @ 82,64,16,16 fill"
    ]);
    // The base takes the right side's unit colour (26: #3366cc), the left half the left
    // side's (21: #33ccbb).
    expect(layout.layers[0]).toMatchObject({
      slice: { left: 52, right: 52 },
      tint: { r: 0x33, g: 0x66, b: 0xcc, alpha: 1 }
    });
    expect(layout.layers[1]).toMatchObject({
      slice: { left: 59, right: 7 },
      tint: { r: 0x33, g: 0xcc, b: 0xbb, alpha: 1 }
    });
    // In the main slot only the outer mask cuts the characters.
    expect(layout.layers[3]?.masks).toEqual([
      {
        source: { kind: "static", name: "honor/bonds/mask_degree_main.png" },
        x: 0,
        y: 0,
        width: 380,
        height: 80,
        fit: "slice",
        slice: { left: 187, right: 187 }
      }
    ]);
  });

  it("scales a sub slot's bonds characters into their windows, the right one turned", () => {
    const layout = getHonorLayout({ ...bonds, slot: "sub", word: null });
    const lines = describeLayers(layout.layers);
    expect(lines.slice(0, 5)).toEqual([
      "honor/bonds/degree_bgBase.png @ 0,0,180,80 slice",
      "honor/bonds/degree_bgColor.png @ 0,0,93,80 slice",
      "honor/bonds/degree_bgTexture_sub.png @ 0,0,180,80 fill",
      "en:bonds_honor/character/chr_sd_21_01.webp?v=2 @ 0.05,-24.72,123.2,104.72 fill",
      "en:bonds_honor/character/chr_sd_26_01.webp?v=2 @ 56.8,-24.72,123.2,104.72 fill"
    ]);
    expect(lines.slice(5)).toEqual([
      "honor/frame_degree_s_3.png @ 0,0,180,80 contain",
      "jp:honor_medal/medal/icon_degree_medal2.webp @ 0,0,52,58 contain",
      "honor/icon_degreeLv.png @ 50,64,16,16 fill",
      "honor/icon_degreeLv.png @ 66,64,16,16 fill",
      "honor/icon_degreeLv.png @ 82,64,16,16 fill"
    ]);
    const [, window] = layout.layers[4]?.masks ?? [];
    expect(window).toMatchObject({ x: 76.5, width: 103.5, rotate: 180 });
    expect(layout.layers[3]?.masks?.[1]).not.toHaveProperty("rotate");
  });
});

describe("honor geometry", () => {
  it("repeats the level icons every ten levels", () => {
    expect([1, 5, 6, 10, 11, 20].map(getHonorLevelIconCounts)).toEqual([
      { regular: 1, upgraded: 0 },
      { regular: 5, upgraded: 0 },
      { regular: 5, upgraded: 1 },
      { regular: 5, upgraded: 5 },
      { regular: 1, upgraded: 0 },
      { regular: 5, upgraded: 5 }
    ]);
    expect(getHonorLevelIconCounts(0)).toBeNull();
  });

  it("tiers medals by ten levels from level 11, up to nine", () => {
    expect([1, 10, 11, 20, 21, 91, 200].map(getHonorMedalTier)).toEqual([
      null,
      null,
      1,
      1,
      2,
      9,
      9
    ]);
  });

  it("shows the low three clear-count digits without leading zeros", () => {
    expect([0, 7, 105, 1005, 12345].map(getLiveMasterDigits)).toEqual([
      [0],
      [7],
      [1, 0, 5],
      [0, 0, 5],
      [3, 4, 5]
    ]);
    expect([1, 9, 10, 20, 21].map(getLiveMasterStarCount)).toEqual([1, 9, 10, 10, 1]);
    expect(getLiveMasterDigitRects(false, 7)[0]?.rect.x).toBeCloseTo(83.37, 2);
  });

  it("accepts only strict bundle names", () => {
    expect(isHonorBundleName("honor_top_000100_event_underwater_cp1")).toBe(true);
    for (const name of ["", "Honor", "honor-1", "a/b", "honor_", "_a", "a".repeat(65)]) {
      expect(isHonorBundleName(name), name).toBe(false);
    }
    expect(isHonorRankMatchBundleName("common/tier_3")).toBe(true);
    expect(isHonorRankMatchBundleName("a/b/c")).toBe(false);
    expect(isHonorRankMatchBundleName("../x")).toBe(false);
  });
});

describe("bonds unit colours", () => {
  it("has the colour of every character unit, a Virtual Singer's in every unit", () => {
    expect(Object.keys(HONOR_BONDS_UNIT_COLORS).map(Number)).toEqual(
      Array.from({ length: 56 }, (_, index) => index + 1)
    );
    expect(
      Object.values(HONOR_BONDS_UNIT_COLORS).every((color) => /^[0-9a-f]{6}$/.test(color))
    ).toBe(true);
    expect([1, 21, 26].map(getHonorBondsUnitColor)).toEqual(["33aaee", "33ccbb", "3366cc"]);
    // Miku (21) in each unit's outfit (27–31) keeps her colour.
    expect([27, 28, 29, 30, 31].map(getHonorBondsUnitColor)).toEqual(Array(5).fill("33ccbb"));
    expect([0, 57, 1.5].map(getHonorBondsUnitColor)).toEqual([null, null, null]);
  });

  it("refuses to draw a side without a colour", () => {
    const spec: HonorBondsSpec = {
      kind: "honor-bonds",
      region: "jp",
      slot: "main",
      left: 1,
      right: 57,
      word: null,
      rarity: null,
      level: null,
      medal: null
    };
    expect(() => getHonorLayout(spec)).toThrow("No colour");
  });
});
