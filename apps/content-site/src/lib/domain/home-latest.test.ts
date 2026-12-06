import { describe, expect, it, vi } from "vitest";
import {
  formatShortDate,
  formatShortDateRange,
  getLatestCardArt,
  getLatestCardAttrIconPath,
  getLatestCardRarity
} from "./home-latest";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const card = (
  rarityType: string | null,
  initialSpecialTrainingStatus: string | null = null,
  assetBundleName: string | null = "res008_no059"
) => ({ rarityType, initialSpecialTrainingStatus, assetBundleName });

describe("getLatestCardArt", () => {
  it("reads member_small art from JP with the region as fallback", () => {
    expect(getLatestCardArt(card("rarity_4"), "en")).toEqual({
      src: "https://assets.example.test/sekai-jp-assets/character/member_small/res008_no059/card_normal.webp",
      fallbackSrc:
        "https://assets.example.test/sekai-en-assets/character/member_small/res008_no059/card_normal.webp"
    });
  });

  it("uses trained art for trained-only cards and no fallback in JP", () => {
    expect(getLatestCardArt(card("rarity_4", "done"), "jp")).toEqual({
      src: "https://assets.example.test/sekai-jp-assets/character/member_small/res008_no059/card_after_training.webp",
      fallbackSrc: null
    });
  });

  it("has no art without an asset bundle", () => {
    expect(getLatestCardArt(card("rarity_4", null, " "), "jp")).toEqual({
      src: null,
      fallbackSrc: null
    });
  });
});

describe("getLatestCardRarity", () => {
  it("shows one star icon per rarity step", () => {
    expect(getLatestCardRarity(card("rarity_3"))).toEqual({
      iconPath: "card_rarity/rarity_star_normal.png",
      count: 3
    });
    expect(getLatestCardRarity(card("rarity_4", "done"))).toEqual({
      iconPath: "card_rarity/rarity_star_afterTraining.png",
      count: 4
    });
  });

  it("shows the birthday icon once for birthday cards", () => {
    expect(getLatestCardRarity(card("rarity_birthday"))).toEqual({
      iconPath: "card_rarity/rarity_birthday.png",
      count: 1
    });
  });

  it("omits the chip for unknown rarities", () => {
    expect(getLatestCardRarity(card(null))).toBeNull();
    expect(getLatestCardRarity(card("rarity_9"))).toBeNull();
  });
});

describe("getLatestCardAttrIconPath", () => {
  it("maps known attributes to the static icon", () => {
    expect(getLatestCardAttrIconPath("cool")).toBe("card_attr/icon_attribute_cool_64.png");
  });

  it("ignores missing or unknown attributes", () => {
    expect(getLatestCardAttrIconPath(null)).toBeNull();
    expect(getLatestCardAttrIconPath("../x")).toBeNull();
  });
});

describe("short dates", () => {
  const start = Date.UTC(2026, 11, 6, 12);
  const end = Date.UTC(2026, 11, 13, 12);
  const now = Date.UTC(2026, 11, 20, 12);

  it("formats month and day within the current year", () => {
    expect(formatShortDate(start, "en-US", now)).toBe("12/06");
    expect(formatShortDate(null, "en-US", now)).toBeNull();
  });

  it("adds the year when the date falls in another year", () => {
    expect(formatShortDate(Date.UTC(2025, 5, 15, 12), "en-US", now)).toBe("06/15/2025");
    expect(formatShortDate(start, "en-US", Date.UTC(2027, 5, 1, 12))).toBe("12/06/2026");
  });

  it("formats a period only when both ends are known", () => {
    expect(formatShortDateRange(start, end, "en-US", "Permanent", now)).toBe("12/06 – 12/13");
    expect(formatShortDateRange(start, Date.UTC(2027, 0, 3, 12), "en-US", "Permanent", now)).toBe(
      "12/06 – 01/03/2027"
    );
    expect(formatShortDateRange(start, null, "en-US", "Permanent", now)).toBeNull();
    expect(formatShortDateRange(null, end, "en-US", "Permanent", now)).toBeNull();
  });

  it("shows the permanent label instead of a placeholder end from 2090 on", () => {
    expect(formatShortDateRange(start, Date.UTC(2099, 11, 31, 12), "en-US", "Permanent", now)).toBe(
      "12/06 – Permanent"
    );
    expect(formatShortDateRange(start, "2090-01-01T00:00:00.000Z", "en-US", "Permanent", now)).toBe(
      "12/06 – Permanent"
    );
    expect(formatShortDateRange(start, Date.UTC(2089, 11, 31, 12), "en-US", "Permanent", now)).toBe(
      "12/06 – 12/31/2089"
    );
    expect(formatShortDateRange(null, Date.UTC(2099, 0, 1), "en-US", "Permanent", now)).toBeNull();
  });
});
